import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const PLUGIN_DIR = join(ROOT, "src", "plugin", "lightroom-mcp-safe.lrplugin");

export function luaFiles(): Array<{ name: string; source: string }> {
  return readdirSync(PLUGIN_DIR).filter((f) => f.endsWith(".lua")).sort().map((name) => ({ name, source: readFileSync(join(PLUGIN_DIR, name), "utf8") }));
}

/** Operations registered in the plugin: name → level. */
export function pluginOps(): Map<string, string> {
  const ops = new Map<string, string>();
  for (const f of luaFiles()) {
    for (const m of f.source.matchAll(/(?:reg|Core\.registerOp)\("([a-zA-Z.]+)",\s*"(read|write|danger)"/g)) ops.set(m[1]!, m[2]!);
  }
  return ops;
}
