import { homedir } from "node:os";
import { describe, expect, it } from "vitest";
import { errorResult, okResult, redactForAudit, scrubMessage, scrubSecret, UNTRUSTED_NOTICE } from "../src/server/sanitize.js";

describe("sanitize", () => {
  it("removes absolute paths and the home folder from messages", () => {
    expect(scrubMessage("Cannot open C:\\Users\\ahmed\\Pictures\\secret.psd")).toBe("Cannot open secret.psd");
    expect(scrubMessage(`failed at ${homedir()}/x/y.png`)).not.toContain(homedir());
    expect(scrubMessage("/var/lib/foo/bar.txt broke")).toBe("bar.txt broke");
  });
  it("truncates very long messages", () => {
    expect(scrubMessage("a".repeat(2000)).length).toBeLessThanOrEqual(601);
  });
  it("replaces the pairing secret wherever it appears", () => {
    const secret = "ab".repeat(32);
    expect(scrubSecret(`token=${secret}!`, secret)).toBe("token=[secret]!");
    expect(scrubSecret("nothing", null)).toBe("nothing");
  });
  it("wraps results with the untrusted-content notice", () => {
    const r = okResult({ a: 1 }, "read");
    expect(r.content[0]!.text).toContain(UNTRUSTED_NOTICE);
    const e = errorResult("X", "C:\\a\\b\\c.psd failed");
    expect(e.isError).toBe(true);
    expect(e.content[0]!.text).not.toContain("C:\\a");
  });
  it("redacts secret-looking keys and shortens values for the audit log", () => {
    const out = redactForAudit({ token: "abc", apiKey: "k", proof: "p", text: "x".repeat(100), list: new Array(20).fill(1), nested: { password: "zz" } }) as Record<string, unknown>;
    expect(out.token).toBe("[redacted]");
    expect(out.apiKey).toBe("[redacted]");
    expect(out.proof).toBe("[redacted]");
    expect(String(out.text)).toMatch(/…\(100\)$/);
    expect((out.list as unknown[]).length).toBe(11);
    expect((out.nested as Record<string, unknown>).password).toBe("[redacted]");
  });
});
