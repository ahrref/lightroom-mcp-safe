// Starts the built server with a temporary home and checks the MCP handshake, tool list and lr_status over stdio.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const home = mkdtempSync(join(tmpdir(), "lrms-smoke-"));
const port = 40000 + Math.floor(Math.random() * 20000);
// Use a random port so the smoke test never collides with a running server.
await import("node:fs").then((fs) => fs.writeFileSync(join(home, "config.json"), JSON.stringify({ port })));

const child = spawn(process.execPath, [join(root, "build/server.js")], { env: { ...process.env, LR_MCP_SAFE_HOME: home }, stdio: ["pipe", "pipe", "pipe"] });
let buf = "";
const pending = new Map();
child.stdout.on("data", (d) => {
  buf += d.toString();
  let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    const msg = JSON.parse(line);
    if (msg.id !== undefined && pending.has(msg.id)) pending.get(msg.id)(msg);
  }
});
child.stderr.on("data", (d) => process.stderr.write(`[server] ${d}`));
let nextId = 1;
const call = (method, params) => new Promise((resolve, reject) => {
  const id = nextId++;
  pending.set(id, resolve);
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  setTimeout(() => reject(new Error(`timeout ${method}`)), 15000);
});

// setup.js must start cleanly from the build folder alone (as in the release zip).
{
  const { execFileSync } = await import("node:child_process");
  const { cpSync } = await import("node:fs");
  const lone = mkdtempSync(join(tmpdir(), "lrms-zip-"));
  cpSync(join(root, "build"), join(lone, "build"), { recursive: true });
  const out = execFileSync(process.execPath, [join(lone, "build/setup.js"), "--no-defaults"], { env: { ...process.env, LR_MCP_SAFE_HOME: join(home, "setup-check") }, cwd: lone, encoding: "utf8" });
  if (!/setup complete/.test(out) || /[0-9a-f]{64}/.test(out)) throw new Error("setup.js output unexpected");
  rmSync(lone, { recursive: true, force: true });
}

try {
  const init = await call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "smoke", version: "0" } });
  if (init.result?.serverInfo?.name !== "lightroom-mcp-safe") throw new Error("bad initialize");
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  const tools = await call("tools/list", {});
  const names = tools.result.tools.map((t) => t.name);
  if (names.length < 50) throw new Error(`only ${names.length} tools`);
  for (const must of ["lr_status", "lr_guide", "batch_run", "photos_search", "develop_basic", "mask_create", "export_photos", "photo_preview", "folder_grant"]) if (!names.includes(must)) throw new Error(`missing ${must}`);
  const status = await call("tools/call", { name: "lr_status", arguments: {} });
  const text = status.result.content[0].text;
  if (!/"ready": ?false/.test(text) || !/not connected/.test(text)) throw new Error(`unexpected status: ${text}`);
  const guide = await call("tools/call", { name: "lr_guide", arguments: { topic: "develop-panels" } });
  if (!/Kelvin/.test(guide.result.content[0].text)) throw new Error("guide missing");
  console.log(`Smoke OK: ${names.length} tools, server answers over stdio, Lightroom correctly reported as not connected.`);
} finally {
  child.kill();
  rmSync(home, { recursive: true, force: true });
}
