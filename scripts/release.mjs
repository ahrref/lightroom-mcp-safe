// Packages the built files into dist/lightroom-mcp-safe-v<version>.zip (run after npm run build).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const files = ["build/package.json", "build/server.js", "build/setup.js", "build/plugin", "windows/install.ps1", "windows/uninstall.ps1", "README.md", "LICENSE",
  "SECURITY.md", "CHANGELOG.md", "docs/SETUP-AR.md", "docs/LR-TEST-CHECKLIST.md", "skills/lightroom-pro/SKILL.md"];
for (const f of files) if (!existsSync(join(root, f))) throw new Error(`Missing ${f}; run npm run build first`);

const dist = join(root, "dist");
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
const zip = join(dist, `lightroom-mcp-safe-v${version}.zip`);
execFileSync("zip", ["-q", "-X", "-r", zip, ...files], { cwd: root, stdio: "inherit" });

const changelog = readFileSync(join(root, "CHANGELOG.md"), "utf8");
const section = changelog.split(/^## /m).find((s) => s.startsWith(version)) ?? "";
writeFileSync(join(dist, "RELEASE_NOTES.md"), `## ${section.trim()}\n\nInstall on Windows: unzip, then run \`powershell -NoProfile -ExecutionPolicy Bypass -File windows\\install.ps1\` (see README / docs/SETUP-AR.md).\n`);
console.log(`Created ${zip}`);
