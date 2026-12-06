import { createServer, type IncomingMessage, type Server as HttpServer, type ServerResponse } from "node:http";
import { type Config, ConfigSchema, type Home, readConfig, readSecret } from "./home.js";
import { rootsFor } from "./paths.js";
import {
  MAX_POLL_BYTES, MAX_RESULT_BYTES, MAX_SKEW_MS, newNonce, open, PollMsg, PROTOCOL_VERSION, type RequestMsg, ResultMsg, seal,
  type StateInfo, type VerifiedResponse,
} from "./protocol.js";

export class BridgeError extends Error {
  constructor(public readonly code: string, message: string) {
    super(message);
  }
}

export interface CallOptions {
  timeoutMs: number;
  level: "read" | "write" | "danger";
}

/** Number of consecutive ports servers may use; must match PORT_COUNT in the plugin. */
export const PORT_RANGE = 10;
const STATE_MAX_AGE_MS = 15_000;
const MAX_FAILED_AUTH_PER_MINUTE = 5;
export const POLL_HOLD_MS = 10_000;

interface Outgoing {
  req: RequestMsg;
  resolve: (r: VerifiedResponse) => void;
  reject: (e: Error) => void;
  timer: NodeJS.Timeout;
  delivered: boolean;
}

interface HeldPoll {
  nonce: string;
  res: ServerResponse;
  timer: NodeJS.Timeout;
}

type State = StateInfo & { ts: number; pluginVersion: string; lrVersion: string };

/**
 * Local HTTP endpoint on 127.0.0.1 that the Lightroom Classic plugin polls (long polling).
 * Every poll and result is authenticated with HMAC-SHA256 over the pairing secret; every answer is signed by the
 * server and bound to the poll's nonce. Requests go out one at a time.
 */
export class BridgeServer {
  private http: HttpServer | null = null;
  private state: State | null = null;
  private waiting: Outgoing[] = [];
  private inFlight = new Map<string, Outgoing>();
  private held: HeldPoll | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private failedAuth: number[] = [];
  private seenNonces = new Map<string, number>();
  private readonly listeners = new Set<() => void>();

  constructor(private readonly home: Home, private readonly log: (msg: string) => void = () => undefined, private readonly holdMs = POLL_HOLD_MS) {}

  get port(): number {
    const addr = this.http?.address();
    return addr && typeof addr === "object" ? addr.port : 0;
  }

  /**
   * Binds the first free loopback port in [basePort, basePort + PORT_RANGE). Claude Desktop can run several
   * copies of this server; each takes its own port and the plugin polls all of them. Pass 0 for an OS-chosen port (tests).
   */
  async start(basePort = readConfig(this.home).port): Promise<void> {
    if (this.http) return;
    const candidates = basePort === 0 ? [0] : Array.from({ length: PORT_RANGE }, (_, i) => basePort + i);
    let lastError: unknown = null;
    for (const port of candidates) {
      const http = createServer((req, res) => void this.onHttp(req, res));
      http.requestTimeout = 60_000;
      http.headersTimeout = 15_000;
      try {
        await new Promise<void>((resolve, reject) => {
          http.once("error", reject);
          http.listen(port, "127.0.0.1", () => {
            http.off("error", reject);
            resolve();
          });
        });
      } catch (e) {
        lastError = e;
        http.close();
        continue;
      }
      http.on("error", (e) => this.log(`http error: ${String((e as Error)?.message ?? e)}`));
      this.http = http;
      return;
    }
    throw new BridgeError("NO_FREE_PORT", `All loopback ports ${basePort}-${basePort + PORT_RANGE - 1} are in use: ${String((lastError as Error)?.message ?? lastError)}`);
  }

  async stop(): Promise<void> {
    for (const o of [...this.waiting, ...this.inFlight.values()]) {
      clearTimeout(o.timer);
      o.reject(new BridgeError("SERVER_STOPPED", "Server stopped"));
    }
    this.waiting = [];
    this.inFlight.clear();
    if (this.held) {
      clearTimeout(this.held.timer);
      this.held.res.destroy();
      this.held = null;
    }
    await new Promise<void>((r) => (this.http ? this.http.close(() => r()) : r()));
    this.http?.closeAllConnections?.();
    this.http = null;
  }

  onStateChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  currentState(): State | null {
    return this.state;
  }

  connected(): boolean {
    return this.state !== null && Date.now() - this.state.ts <= STATE_MAX_AGE_MS;
  }

  /** Explains why Lightroom cannot take requests right now, or returns null when it can. */
  availabilityProblem(): string | null {
    if (!this.http) return "This server could not open a local port for Lightroom (all ports in its range are busy). Close other copies of the server or change \"port\" in config.json.";
    if (!this.state) return "The Lightroom plugin is not connected. Open Lightroom Classic and make sure the \"Lightroom MCP Safe\" plugin is enabled (File > Plug-in Manager).";
    if (!this.connected()) return "The Lightroom plugin stopped polling. Check that Lightroom Classic is still open and responsive.";
    if (!this.state.autoRun) return "Lightroom is connected but not accepting requests. In Lightroom choose File > Plug-in Extras > Start accepting AI requests.";
    return null;
  }

  call(op: string, args: unknown, opts: CallOptions): Promise<VerifiedResponse> {
    const run = () => this.callNow(op, args, opts);
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private callNow(op: string, args: unknown, opts: CallOptions): Promise<VerifiedResponse> {
    const problem = this.availabilityProblem();
    if (problem) return Promise.reject(new BridgeError("BRIDGE_UNAVAILABLE", problem));
    const req: RequestMsg = { id: newNonce(), op, level: opts.level, args: args ?? {}, exp: Date.now() + opts.timeoutMs };
    return new Promise<VerifiedResponse>((resolve, reject) => {
      const o: Outgoing = {
        req, resolve, reject, delivered: false,
        timer: setTimeout(() => {
          this.waiting = this.waiting.filter((w) => w !== o);
          this.inFlight.delete(req.id);
          reject(new BridgeError("TIMEOUT", o.delivered
            ? (opts.level === "danger"
              ? "Lightroom did not answer in time. The operation may still be waiting for Approve in Lightroom, or Lightroom is busy."
              : "Lightroom did not answer in time. It may be busy (for example rendering or exporting) or showing a dialog.")
            : "Lightroom did not pick up the request in time. Check that it is open and accepting requests."));
        }, opts.timeoutMs),
      };
      this.waiting.push(o);
      this.flushHeld();
    });
  }

  // ---- HTTP -------------------------------------------------------------------

  private tooManyFailures(): boolean {
    const cutoff = Date.now() - 60_000;
    this.failedAuth = this.failedAuth.filter((t) => t > cutoff);
    return this.failedAuth.length >= MAX_FAILED_AUTH_PER_MINUTE;
  }

  private refuse(res: ServerResponse, status: number, reason: string, countAsFailure: boolean, extra: Record<string, unknown> = {}): void {
    if (countAsFailure) this.failedAuth.push(Date.now());
    if (status === 401 || status === 429) this.log(`request refused: ${reason}`);
    res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(JSON.stringify({ error: status === 401 ? (extra.error ?? "unauthorized") : "refused", ...extra }));
  }

  private readBody(req: IncomingMessage, max: number): Promise<string | null> {
    return new Promise((resolve) => {
      const chunks: Buffer[] = [];
      let size = 0;
      let done = false;
      req.on("data", (c: Buffer) => {
        size += c.length;
        if (size > max) {
          if (!done) {
            done = true;
            resolve(null);
          }
          req.destroy();
          return;
        }
        chunks.push(c);
      });
      req.on("end", () => {
        if (!done) {
          done = true;
          resolve(Buffer.concat(chunks).toString("utf8"));
        }
      });
      req.on("error", () => {
        if (!done) {
          done = true;
          resolve(null);
        }
      });
    });
  }

  /** Accepts a nonce once within the skew window. */
  private freshNonce(nonce: string, ts: number): boolean {
    const now = Date.now();
    if (Math.abs(now - ts) > MAX_SKEW_MS) return false;
    for (const [n, t] of this.seenNonces) if (now - t > MAX_SKEW_MS * 2) this.seenNonces.delete(n);
    if (this.seenNonces.has(nonce)) return false;
    this.seenNonces.set(nonce, now);
    return true;
  }

  private async onHttp(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const remote = String(req.socket.remoteAddress ?? "");
    if (remote !== "127.0.0.1" && remote !== "::1" && remote !== "::ffff:127.0.0.1") return this.refuse(res, 403, "non-loopback", false);
    // Browsers send Origin; the plugin does not. Refusing it blocks web pages from talking to the bridge.
    if (req.headers.origin !== undefined) return this.refuse(res, 403, "browser origin", false);
    const path = (req.url ?? "").split("?")[0];
    if (req.method !== "POST" || (path !== "/lrms/v1/poll" && path !== "/lrms/v1/result")) return this.refuse(res, 404, "unknown route", false);
    if (this.tooManyFailures()) return this.refuse(res, 429, "locked", false);
    let secret: string;
    try {
      secret = readSecret(this.home);
    } catch {
      return this.refuse(res, 503, "not set up", false);
    }
    const isPoll = path === "/lrms/v1/poll";
    const raw = await this.readBody(req, isPoll ? MAX_POLL_BYTES : MAX_RESULT_BYTES);
    if (raw === null) return this.refuse(res, 413, "body too large", true);
    let parsed: unknown;
    try {
      parsed = open(secret, isPoll ? "poll" : "res", raw);
    } catch (e) {
      return this.refuse(res, 401, String((e as Error).message), true, { error: "signature" });
    }
    // From here the sender proved it holds the key. A clock difference is not an attack: tell the plugin our time
    // (not secret) so it can correct its clock. Replays are still refused by the nonce cache.
    if (isPoll) {
      const poll = PollMsg.safeParse(parsed);
      if (!poll.success) return this.refuse(res, 401, "malformed poll", true, { error: "malformed" });
      if (!this.freshNonce(poll.data.nonce, poll.data.ts)) return this.refuse(res, 401, "stale or replayed poll", false, { error: "stale", now: Date.now() });
      const first = this.state === null;
      this.state = { ...poll.data.state, ts: Date.now(), pluginVersion: poll.data.pluginVersion, lrVersion: poll.data.lrVersion };
      if (first) this.log(`plugin connected (Lightroom ${poll.data.lrVersion}, plugin ${poll.data.pluginVersion})`);
      this.listeners.forEach((fn) => fn());
      this.holdPoll(secret, poll.data.nonce, res);
      return;
    }
    const result = ResultMsg.safeParse(parsed);
    if (!result.success) return this.refuse(res, 401, "malformed result", true, { error: "malformed" });
    if (!this.freshNonce(result.data.nonce, result.data.ts)) return this.refuse(res, 401, "stale or replayed result", false, { error: "stale", now: Date.now() });
    const o = this.inFlight.get(result.data.id);
    res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(JSON.stringify({ ok: true }));
    if (!o) return;
    clearTimeout(o.timer);
    this.inFlight.delete(result.data.id);
    const r = result.data;
    if (r.ok) o.resolve({ ok: true, data: r.data ?? null });
    else o.resolve({ ok: false, code: r.code ?? "LR_ERROR", message: r.message ?? "Unknown error" });
  }

  private pluginConfig(cfg: Config): unknown {
    return {
      protocol: PROTOCOL_VERSION,
      approvalForWrites: cfg.approvalForWrites,
      approvalForDanger: cfg.approvalForDanger,
      approvalForImport: cfg.approvalForImport,
      approvalForGrants: cfg.approvalForGrants,
      approvalForRemove: cfg.approvalForRemove,
      previewMaxPx: cfg.previewMaxPx,
      bulkApprovalThreshold: cfg.bulkApprovalThreshold,
      roots: { media: rootsFor(cfg, "media"), output: rootsFor(cfg, "output") },
    };
  }

  private answer(secret: string, nonce: string, res: ServerResponse, req: RequestMsg | null): void {
    let cfg: Config;
    try {
      cfg = readConfig(this.home);
    } catch {
      cfg = ConfigSchema.parse({});
    }
    const body = { t: req ? "req" : "idle", v: PROTOCOL_VERSION, replyTo: nonce, ts: Date.now(), req, config: this.pluginConfig(cfg) };
    res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(JSON.stringify(seal(secret, "srv", body)));
  }

  private holdPoll(secret: string, nonce: string, res: ServerResponse): void {
    if (this.held) {
      // A newer poll replaces the held one; answer the old one idle.
      const old = this.held;
      clearTimeout(old.timer);
      this.held = null;
      this.answer(secret, old.nonce, old.res, null);
    }
    const next = this.state?.autoRun ? this.waiting.shift() : undefined;
    if (next) return this.deliver(secret, nonce, res, next);
    const held: HeldPoll = {
      nonce, res,
      timer: setTimeout(() => {
        if (this.held === held) this.held = null;
        this.answer(secret, nonce, res, null);
      }, this.holdMs),
    };
    res.on("close", () => {
      if (this.held === held) {
        clearTimeout(held.timer);
        this.held = null;
      }
    });
    this.held = held;
  }

  private deliver(secret: string, nonce: string, res: ServerResponse, o: Outgoing): void {
    if (Date.now() >= o.req.exp) return this.answer(secret, nonce, res, null);
    o.delivered = true;
    this.inFlight.set(o.req.id, o);
    this.answer(secret, nonce, res, o.req);
  }

  private flushHeld(): void {
    if (!this.held || !this.state?.autoRun || this.waiting.length === 0) return;
    let secret: string;
    try {
      secret = readSecret(this.home);
    } catch {
      return;
    }
    const held = this.held;
    this.held = null;
    clearTimeout(held.timer);
    this.deliver(secret, held.nonce, held.res, this.waiting.shift()!);
  }
}
