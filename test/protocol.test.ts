import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { asciiJson, open, seal, sign } from "../src/server/protocol.js";

const secret = "ab".repeat(32);

describe("protocol", () => {
  it("signs kind + newline + body with HMAC-SHA256 keyed by the hex pairing code as text", () => {
    const want = createHmac("sha256", Buffer.from(secret, "utf8")).update("poll\n{}").digest("hex");
    expect(sign(secret, "poll", "{}")).toBe(want);
  });
  it("escapes all non-ASCII so both sides hash the same bytes", () => {
    const t = asciiJson({ a: "مرحبا 😀" });
    expect([...t].every((c) => c.charCodeAt(0) < 128)).toBe(true);
    expect(JSON.parse(t)).toEqual({ a: "مرحبا 😀" });
  });
  it("seal/open round-trips and refuses tampering, wrong kind and wrong key", () => {
    const env = seal(secret, "srv", { x: 1 });
    expect(open(secret, "srv", JSON.stringify(env))).toEqual({ x: 1 });
    expect(() => open(secret, "poll", JSON.stringify(env))).toThrow(/signature/);
    expect(() => open("cd".repeat(32), "srv", JSON.stringify(env))).toThrow(/signature/);
    expect(() => open(secret, "srv", JSON.stringify({ ...env, body: '{"x":2}' }))).toThrow(/signature/);
    expect(() => open(secret, "srv", "not json")).toThrow(/malformed/);
  });
});
