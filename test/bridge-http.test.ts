import { request } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BridgeServer } from "../src/server/bridge.js";
import { ensureHome, homePaths, readSecret, type Home } from "../src/server/home.js";
import { newNonce, open, seal } from "../src/server/protocol.js";

let dir: string;
let home: Home;
let bridge: BridgeServer;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "lrms-http-"));
  home = homePaths(dir);
  ensureHome(home);
  bridge = new BridgeServer(home, () => undefined, 200);
  await bridge.start(0);
});
afterEach(async () => {
  await bridge.stop();
  rmSync(dir, { recursive: true, force: true });
});

function post(path: string, body: string, headers: Record<string, string> = {}): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port: bridge.port, path, method: "POST", headers: { "content-type": "application/json", ...headers } }, (res) => {
      let b = "";
      res.on("data", (c) => (b += c));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body: b }));
    });
    req.on("error", reject);
    req.end(body);
  });
}

const pollMsg = (over: Record<string, unknown> = {}) => ({
  t: "poll", v: 1, ts: Date.now(), nonce: newNonce(), pluginVersion: "t", lrVersion: "16.0", state: { autoRun: true, pending: 0 }, ...over,
});

describe("bridge HTTP endpoint", () => {
  it("answers a signed poll with a signed answer bound to the poll nonce", async () => {
    const secret = readSecret(home);
    const msg = pollMsg();
    const r = await post("/lrms/v1/poll", JSON.stringify(seal(secret, "poll", msg)));
    expect(r.status).toBe(200);
    const ans = open(secret, "srv", r.body) as { t: string; replyTo: string; config: { roots: unknown } };
    expect(ans.t).toBe("idle");
    expect(ans.replyTo).toBe(msg.nonce);
    expect(r.body).not.toContain(secret);
    expect(bridge.connected()).toBe(true);
  });

  it("delivers a queued request and resolves it with the signed result", async () => {
    const secret = readSecret(home);
    await post("/lrms/v1/poll", JSON.stringify(seal(secret, "poll", pollMsg())));
    const pending = bridge.call("catalog.info", { a: 1 }, { timeoutMs: 5000, level: "read" });
    const r = await post("/lrms/v1/poll", JSON.stringify(seal(secret, "poll", pollMsg())));
    const ans = open(secret, "srv", r.body) as { t: string; req: { id: string; op: string; level: string; args: unknown } };
    expect(ans.t).toBe("req");
    expect(ans.req).toMatchObject({ op: "catalog.info", level: "read", args: { a: 1 } });
    const res = await post("/lrms/v1/result", JSON.stringify(seal(secret, "res", { t: "res", v: 1, ts: Date.now(), nonce: newNonce(), id: ans.req.id, ok: true, data: { photos: 3 } })));
    expect(res.status).toBe(200);
    await expect(pending).resolves.toEqual({ ok: true, data: { photos: 3 } });
  });

  it("refuses unsigned, wrongly signed, replayed and stale polls", async () => {
    const secret = readSecret(home);
    expect((await post("/lrms/v1/poll", "{}")).status).toBe(401);
    expect((await post("/lrms/v1/poll", JSON.stringify(seal("ab".repeat(32), "poll", pollMsg())))).status).toBe(401);
    const once = JSON.stringify(seal(secret, "poll", pollMsg()));
    expect((await post("/lrms/v1/poll", once)).status).toBe(200);
    expect((await post("/lrms/v1/poll", once)).status).toBe(401);
    expect((await post("/lrms/v1/poll", JSON.stringify(seal(secret, "poll", pollMsg({ ts: Date.now() - 10 * 60_000 }))))).status).toBe(401);
  });

  it("tells a correctly signed but clock-skewed plugin the server time, without counting it as a failure", async () => {
    const secret = readSecret(home);
    for (let i = 0; i < 6; i++) {
      const r = await post("/lrms/v1/poll", JSON.stringify(seal(secret, "poll", pollMsg({ ts: Date.now() - 3 * 3600_000 }))));
      expect(r.status).toBe(401);
      const body = JSON.parse(r.body) as { error: string; now: number };
      expect(body.error).toBe("stale");
      expect(Math.abs(body.now - Date.now())).toBeLessThan(5000);
    }
    expect((await post("/lrms/v1/poll", JSON.stringify(seal(secret, "poll", pollMsg())))).status).toBe(200);
  });

  it("a wrong key gets no server time", async () => {
    const r = await post("/lrms/v1/poll", JSON.stringify(seal("ab".repeat(32), "poll", pollMsg())));
    expect(JSON.parse(r.body)).toEqual({ error: "signature" });
  });

  it("locks out after repeated failures, even for the right key", async () => {
    const secret = readSecret(home);
    for (let i = 0; i < 5; i++) await post("/lrms/v1/poll", JSON.stringify(seal("ab".repeat(32), "poll", pollMsg())));
    expect((await post("/lrms/v1/poll", JSON.stringify(seal(secret, "poll", pollMsg())))).status).toBe(429);
  });

  it("refuses browsers (Origin header), unknown routes and other methods", async () => {
    const secret = readSecret(home);
    expect((await post("/lrms/v1/poll", JSON.stringify(seal(secret, "poll", pollMsg())), { origin: "https://evil.example" })).status).toBe(403);
    expect((await post("/other", "{}")).status).toBe(404);
  });

  it("does not deliver requests while the plugin says it is not accepting", async () => {
    const secret = readSecret(home);
    await post("/lrms/v1/poll", JSON.stringify(seal(secret, "poll", pollMsg({ state: { autoRun: false, pending: 0 } }))));
    await expect(bridge.call("catalog.info", {}, { timeoutMs: 1000, level: "read" })).rejects.toThrow(/not accepting/);
  });

  it("result for an unknown id is ignored, and a forged result is refused", async () => {
    const secret = readSecret(home);
    const forged = seal("ef".repeat(32), "res", { t: "res", v: 1, ts: Date.now(), nonce: newNonce(), id: newNonce(), ok: true });
    expect((await post("/lrms/v1/result", JSON.stringify(forged))).status).toBe(401);
    const unknown = seal(secret, "res", { t: "res", v: 1, ts: Date.now(), nonce: newNonce(), id: newNonce(), ok: true });
    expect((await post("/lrms/v1/result", JSON.stringify(unknown))).status).toBe(200);
  });
});
