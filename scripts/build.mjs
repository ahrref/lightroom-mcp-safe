// Builds build/server.js and build/setup.js (self-contained bundles) and copies the Lightroom plugin to build/plugin.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "build");
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const common = {
  bundle: true,
  platform: "node",
  target: "node20",
  format: "esm",
  legalComments: "eof",
  banner: {
    js: "#!/usr/bin/env node\nimport { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
  },
  logLevel: "warning",
};

await build({ ...common, entryPoints: [join(root, "src/server/index.ts")], outfile: join(out, "server.js") });
await build({ ...common, entryPoints: [join(root, "src/server/setup.ts")], outfile: join(out, "setup.js") });

// The bundles are ES modules; mark the folder so every Node 20+ release loads them as ESM
// even when the release zip is unpacked without the repository's package.json.
writeFileSync(join(out, "package.json"), JSON.stringify({ type: "module", private: true }, null, 2) + "\n");

// Plugin: plain Lua files, version kept in sync with package.json.
const pluginName = "lightroom-mcp-safe.lrplugin";
cpSync(join(root, "src/plugin", pluginName), join(out, "plugin", pluginName), { recursive: true });
const corePath = join(out, "plugin", pluginName, "Core.lua");
writeFileSync(corePath, readFileSync(corePath, "utf8").replace(/VERSION = "[^"]+"/, `VERSION = "${version}"`));
const [maj, min, rev] = version.split(".").map(Number);
const infoPath = join(out, "plugin", pluginName, "Info.lua");
writeFileSync(infoPath, readFileSync(infoPath, "utf8").replace(/VERSION = \{[^}]*\}/, `VERSION = { major = ${maj}, minor = ${min}, revision = ${rev}, build = 0 }`));

console.log(`Built version ${version} into build/`);
