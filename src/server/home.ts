import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

export const DEFAULT_PORT = 47851;

/** Private folder: %APPDATA%\lr-mcp-safe on Windows, ~/Library/Application Support/lr-mcp-safe on macOS, or LR_MCP_SAFE_HOME. */
export function resolveHome(): string {
  const env = process.env.LR_MCP_SAFE_HOME;
  if (env && env.trim() !== "") return env;
  if (process.platform === "darwin") return join(homedir(), "Library", "Application Support", "lr-mcp-safe");
  if (process.platform === "win32") return join(process.env.APPDATA ?? join(homedir(), "AppData", "Roaming"), "lr-mcp-safe");
  return join(homedir(), ".config", "lr-mcp-safe");
}

export const Purpose = z.enum(["media", "output"]);
export type Purpose = z.infer<typeof Purpose>;

export const ConfigSchema = z.object({
  /** First loopback port of the range the Lightroom plugin polls (10 ports). */
  port: z.number().int().min(1024).max(65535).default(DEFAULT_PORT),
  roots: z
    .object({
      /** Folders photos may be imported from. */
      media: z.array(z.string()).default([]),
      /** Folders exports may be written to. */
      output: z.array(z.string()).default([]),
    })
    .default({ media: [], output: [] }),
  approvalForWrites: z.boolean().default(false),
  /** When false, danger-level operations run without Approve in the panel (folder grants have their own switch). Opt-in via setup --no-danger-approval. */
  approvalForDanger: z.boolean().default(true),
  /** When false, photos_import runs without Approve (imports stay limited to allowed media folders). Opt-in via setup --no-import-approval. */
  approvalForImport: z.boolean().default(true),
  /** When false, folder_grant runs without Approve. Drive roots, the home folder, hidden, system and application-data folders are still refused. Opt-in via setup --no-grant-approval. */
  approvalForGrants: z.boolean().default(true),
  /** When false, photos_remove_from_catalog runs without Approve (files on disk are never deleted; at most 500 photos per call). Opt-in via setup --no-remove-approval. */
  approvalForRemove: z.boolean().default(true),
  approvalTimeoutMs: z.number().int().min(10_000).max(900_000).default(170_000),
  auditRetentionDays: z.number().int().min(1).max(3650).default(30),
  /** Longest edge of preview images sent to the AI client. */
  previewMaxPx: z.number().int().min(128).max(2048).default(1024),
  /** Write operations touching more photos than this ask for Approve in Lightroom. */
  bulkApprovalThreshold: z.number().int().min(1).max(10_000).default(50),
});
export type Config = z.infer<typeof ConfigSchema>;

export interface Home {
  dir: string;
  secretFile: string;
  configFile: string;
  auditFile: string;
  pluginDir: string;
}


export function homePaths(dir = resolveHome()): Home {
  return {
    dir,
    secretFile: join(dir, "secret.key"),
    configFile: join(dir, "config.json"),
    auditFile: join(dir, "audit.log"),
    pluginDir: join(dir, "plugin"),
  };
}

function ensurePrivateDir(p: string): void {
  if (!existsSync(p)) mkdirSync(p, { recursive: true, mode: 0o700 });
  if (process.platform !== "win32") chmodSync(p, 0o700);
}

export function writePrivateFile(p: string, data: string): void {
  const tmp = `${p}.${process.pid}.tmp`;
  writeFileSync(tmp, data, { encoding: "utf8", mode: 0o600 });
  renameSync(tmp, p);
  if (process.platform !== "win32") chmodSync(p, 0o600);
}

/** Creates the private folder, a 256-bit pairing secret and a default config if missing. */
export function ensureHome(home: Home): void {
  ensurePrivateDir(home.dir);
  if (!existsSync(home.secretFile)) writePrivateFile(home.secretFile, randomBytes(32).toString("hex"));
  if (!existsSync(home.configFile)) writePrivateFile(home.configFile, JSON.stringify(ConfigSchema.parse({}), null, 2));
}

export function readSecret(home: Home): string {
  const key = readFileSync(home.secretFile, "utf8").replace(/\s+/g, "");
  if (!/^[0-9a-f]{64}$/.test(key)) throw new Error("secret.key is invalid; run setup with --rotate-key");
  return key;
}

export function rotateSecret(home: Home): void {
  writePrivateFile(home.secretFile, randomBytes(32).toString("hex"));
}

export function readConfig(home: Home): Config {
  if (!existsSync(home.configFile)) return ConfigSchema.parse({});
  return ConfigSchema.parse(JSON.parse(readFileSync(home.configFile, "utf8")));
}

export function writeConfig(home: Home, cfg: Config): void {
  writePrivateFile(home.configFile, JSON.stringify(ConfigSchema.parse(cfg), null, 2));
}
