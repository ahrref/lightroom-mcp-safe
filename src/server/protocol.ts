import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export const PROTOCOL_VERSION = 1;

/**
 * Wire protocol between this server and the Lightroom Classic plugin.
 *
 * Lightroom plugins cannot accept WebSockets, so the plugin polls the server over HTTP on 127.0.0.1.
 * Every message in both directions is an envelope {"body": "<json text>", "sig": "<hex>"} where
 *   sig = HMAC-SHA256(key = the 64-character hex pairing code as ASCII text, kind + "\n" + body)
 * (The key is the hex text itself, not its bytes, so Lightroom's native HMAC, which takes a text key, gives the same result.)
 * and kind is "poll" (plugin → server), "srv" (server → plugin answer to a poll) or "res" (plugin → server result).
 * The body text is pure ASCII (non-ASCII escaped as \uXXXX on both sides) so both sides hash identical bytes.
 * Polls carry a fresh nonce and a timestamp; the server's answer echoes that nonce, so neither side can be fed a
 * replayed message. A request also carries an expiry after which the plugin drops it.
 */
export type SigKind = "poll" | "srv" | "res";

export function sign(secret: string, kind: SigKind, body: string): string {
  return createHmac("sha256", Buffer.from(secret, "utf8")).update(`${kind}\n${body}`, "utf8").digest("hex");
}

export function newNonce(): string {
  return randomBytes(16).toString("hex");
}

export function safeEqualHex(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length || !/^[0-9a-f]*$/.test(a + b)) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

/** JSON with every non-ASCII character escaped, matching the plugin's encoder. */
export function asciiJson(value: unknown): string {
  return JSON.stringify(value ?? null).replace(/[\u007f-￿]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
}

export interface Envelope {
  body: string;
  sig: string;
}

export function seal(secret: string, kind: SigKind, value: unknown): Envelope {
  const body = asciiJson(value);
  return { body, sig: sign(secret, kind, body) };
}

/** Parses and authenticates an envelope; throws on any problem. */
export function open(secret: string, kind: SigKind, raw: string): unknown {
  let env: Partial<Envelope>;
  try {
    env = JSON.parse(raw) as Partial<Envelope>;
  } catch {
    throw new Error("malformed envelope");
  }
  if (!env || typeof env.body !== "string" || typeof env.sig !== "string") throw new Error("malformed envelope");
  if (!safeEqualHex(sign(secret, kind, env.body), env.sig)) throw new Error("bad signature");
  return JSON.parse(env.body) as unknown;
}

const Hex32 = z.string().regex(/^[0-9a-f]{32}$/);

export const StateInfo = z.object({
  autoRun: z.boolean(),
  pending: z.number().int().min(0).max(1000),
  module: z.string().max(40).nullable().optional(),
  catalog: z.string().max(300).nullable().optional(),
  selected: z.number().int().min(0).nullable().optional(),
});
export type StateInfo = z.infer<typeof StateInfo>;

export const PollMsg = z.object({
  t: z.literal("poll"),
  v: z.literal(PROTOCOL_VERSION),
  ts: z.number(),
  nonce: Hex32,
  pluginVersion: z.string().max(40),
  lrVersion: z.string().max(60),
  state: StateInfo,
});

export const ResultMsg = z.object({
  t: z.literal("res"),
  v: z.literal(PROTOCOL_VERSION),
  ts: z.number(),
  nonce: Hex32,
  id: Hex32,
  ok: z.boolean(),
  data: z.unknown().optional(),
  code: z.string().max(60).optional(),
  message: z.string().max(2000).optional(),
});

export interface RequestMsg {
  id: string;
  op: string;
  level: "read" | "write" | "danger";
  args: unknown;
  /** Absolute epoch ms after which the plugin must drop the request unanswered. */
  exp: number;
}

export type VerifiedResponse = { ok: true; data: unknown } | { ok: false; code: string; message: string };

/** Polls and acknowledgements are tiny; results may carry a base64 JPEG preview. */
export const MAX_POLL_BYTES = 64 * 1024;
export const MAX_RESULT_BYTES = 24 * 1024 * 1024;
/** Allowed clock difference between the plugin and the server. */
export const MAX_SKEW_MS = 120_000;
