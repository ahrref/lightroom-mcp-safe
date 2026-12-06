/**
 * One-time setup. Never elevates privileges and never runs shell commands.
 *   node build/setup.js [--media DIR] [--output DIR] [--approve-writes] [--port N] [--rotate-key]
 *                       [--bulk-threshold N] [--print-config] [--revoke DIR] [--no-defaults]
 *                       [--no-danger-approval | --danger-approval]
 *                       [--no-import-approval | --import-approval] [--no-grant-approval | --grant-approval] [--no-remove-approval | --remove-approval]
 */
import { existsSync, mkdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ensureHome, homePaths, readConfig, rotateSecret, writeConfig, type Purpose } from "./home.js";
import { expandHome } from "./paths.js";

function arg(name: string): string[] {
  const out: string[] = [];
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === `--${name}` && i + 1 < argv.length) out.push(argv[++i]!);
  }
  return out;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

function ensureDir(p: string): string {
  const dir = resolve(expandHome(p));
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  if (!statSync(dir).isDirectory()) throw new Error(`${dir} is not a folder`);
  return dir;
}

const home = homePaths();
ensureHome(home);
if (flag("rotate-key")) rotateSecret(home);

const cfg = readConfig(home);
let changed = false;
for (const purpose of ["media", "output"] as Purpose[]) {
  for (const dir of arg(purpose)) {
    const d = ensureDir(dir);
    if (!cfg.roots[purpose].includes(d)) {
      cfg.roots[purpose].push(d);
      changed = true;
    }
  }
}
for (const dir of arg("revoke")) {
  const d = resolve(expandHome(dir));
  for (const purpose of ["media", "output"] as Purpose[]) {
    const before = cfg.roots[purpose].length;
    cfg.roots[purpose] = cfg.roots[purpose].filter((r) => (process.platform === "win32" ? r.toLowerCase() !== d.toLowerCase() : r !== d));
    if (cfg.roots[purpose].length !== before) changed = true;
  }
}
if (flag("no-danger-approval")) {
  cfg.approvalForDanger = false;
  changed = true;
}
if (flag("danger-approval")) {
  cfg.approvalForDanger = true;
  changed = true;
}
if (flag("no-import-approval")) {
  cfg.approvalForImport = false;
  changed = true;
}
if (flag("import-approval")) {
  cfg.approvalForImport = true;
  changed = true;
}
if (flag("no-grant-approval")) {
  cfg.approvalForGrants = false;
  changed = true;
}
if (flag("grant-approval")) {
  cfg.approvalForGrants = true;
  changed = true;
}
if (flag("no-remove-approval")) {
  cfg.approvalForRemove = false;
  changed = true;
}
if (flag("remove-approval")) {
  cfg.approvalForRemove = true;
  changed = true;
}
if (flag("approve-writes")) {
  cfg.approvalForWrites = true;
  changed = true;
}
const bulk = arg("bulk-threshold")[0];
if (bulk) {
  cfg.bulkApprovalThreshold = Number(bulk);
  changed = true;
}
const port = arg("port")[0];
if (port) {
  cfg.port = Number(port);
  changed = true;
}
const noRoots = Object.values(cfg.roots).every((r) => r.length === 0);
if (noRoots && !flag("no-defaults")) {
  const base = join(homedir(), "Pictures", "Lightroom-MCP");
  cfg.roots.media = [ensureDir(join(base, "import"))];
  cfg.roots.output = [ensureDir(join(base, "export"))];
  changed = true;
}
if (changed) writeConfig(home, cfg);

const serverPath = join(dirname(fileURLToPath(import.meta.url)), "server.js").replace(/\\/g, "\\\\");
const out: string[] = [];
out.push(`lightroom-mcp-safe setup complete.`);
out.push(`Private folder: ${home.dir}`);
out.push(`Loopback ports: ${cfg.port}-${cfg.port + 9} (the Lightroom plugin polls this range)`);
out.push(`Allowed folders:`);
for (const [k, v] of Object.entries(cfg.roots)) out.push(`  ${k.padEnd(8)} ${v.length ? v.join(" | ") : "(none)"}`);
out.push(`Approval for every write: ${cfg.approvalForWrites ? "on" : "off"}`);
out.push(`Approval for dangerous operations: ${cfg.approvalForDanger ? "on" : "OFF (import, remove, reset run without Approve)"}`);
out.push(`Approval for imports: ${cfg.approvalForDanger && cfg.approvalForImport ? "on" : "OFF (photos are added from allowed folders without Approve)"}`);
out.push(`Approval for removing photos from the catalog: ${cfg.approvalForDanger && cfg.approvalForRemove ? "on" : "OFF (photos leave the catalog without Approve; files on disk stay)"}`);
out.push(`Approval for folder grants: ${cfg.approvalForGrants ? "on" : "OFF (the AI can allow folders itself; system, hidden and whole-drive folders are still refused)"}`);
out.push(`Approval for writes on more than ${cfg.bulkApprovalThreshold} photos: on`);
out.push(`Pairing: the Lightroom plugin reads the key from the private folder automatically (same Windows user). Nothing to paste.`);
out.push(``);
out.push(`Add to your MCP client (claude_desktop_config.json):`);
out.push(JSON.stringify({ mcpServers: { lightroom: { command: "node", args: [serverPath] } } }, null, 2));
out.push(``);
out.push(`Then restart Lightroom Classic and choose File > Plug-in Extras > Start accepting AI requests.`);
if (flag("print-config")) out.push(JSON.stringify(cfg, null, 2));
console.log(out.join("\n"));
