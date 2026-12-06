import { appendFileSync, chmodSync, existsSync, readFileSync, renameSync, statSync } from "node:fs";
import { redactForAudit } from "./sanitize.js";

const MAX_BYTES = 5 * 1024 * 1024;

export interface AuditEntry {
  tool: string;
  level: string;
  ok: boolean;
  code?: string;
  ms: number;
  args: unknown;
}

/** Local append-only log of every tool call (arguments shortened, secrets redacted). Never sent anywhere. */
export class AuditLog {
  constructor(private readonly file: string, private readonly retentionDays: number) {}

  write(e: AuditEntry): void {
    try {
      if (existsSync(this.file) && statSync(this.file).size > MAX_BYTES) this.rotate();
      const line = JSON.stringify({ ts: new Date().toISOString(), ...e, args: redactForAudit(e.args) }) + "\n";
      appendFileSync(this.file, line, { encoding: "utf8", mode: 0o600 });
      if (process.platform !== "win32") chmodSync(this.file, 0o600);
    } catch {
      // Logging must never break a tool call.
    }
  }

  private rotate(): void {
    const cutoff = Date.now() - this.retentionDays * 86_400_000;
    const kept = readFileSync(this.file, "utf8")
      .split("\n")
      .filter((l) => {
        try {
          return Date.parse((JSON.parse(l) as { ts: string }).ts) >= cutoff;
        } catch {
          return false;
        }
      })
      .slice(-5000);
    renameSync(this.file, `${this.file}.1`);
    if (kept.length) appendFileSync(this.file, kept.join("\n") + "\n", { mode: 0o600 });
  }
}
