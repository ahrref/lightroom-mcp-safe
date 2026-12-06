import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { BOOLEAN_SETTINGS, CURVE_SETTINGS, LOCAL_KEYS, NUMERIC_SETTINGS, STRING_SETTINGS } from "../src/server/tools/develop.js";
import { ALL_TOOLS } from "../src/server/tools/index.js";
import { luaFiles, PLUGIN_DIR, pluginOps } from "./helpers.js";

describe("server tools and plugin operations agree", () => {
  const ops = pluginOps();
  it("every tool maps to a plugin operation with the same level", () => {
    for (const t of ALL_TOOLS) {
      expect(ops.has(t.op), `${t.name} → ${t.op} missing in plugin`).toBe(true);
      expect(ops.get(t.op), `${t.name} level`).toBe(t.level);
    }
  });
  it("internal operations exist with the expected levels", () => {
    expect(ops.get("system.ping")).toBe("read");
    expect(ops.get("batch.run")).toBe("write");
    expect(ops.get("system.grantFolder")).toBe("danger");
  });
  it("has a sensible number of tools with unique names", () => {
    const names = ALL_TOOLS.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names.length).toBeGreaterThanOrEqual(45);
  });
  it("every input schema is accepted by MCP clients (no tuple-style items arrays)", () => {
    const walk = (node: unknown, where: string): void => {
      if (Array.isArray(node)) return node.forEach((n, i) => walk(n, `${where}[${i}]`));
      if (!node || typeof node !== "object") return;
      for (const [k, v] of Object.entries(node)) {
        if (k === "items") expect(Array.isArray(v), `${where}.items must be an object`).toBe(false);
        if (k === "prefixItems") throw new Error(`${where} uses prefixItems`);
        walk(v, `${where}.${k}`);
      }
    };
    for (const t of ALL_TOOLS) walk(z.toJSONSchema(z.object(t.input), { io: "input" }), t.name);
  });
  it("the develop allowlist is identical in the server and the plugin", () => {
    const src = readFileSync(join(PLUGIN_DIR, "OpsDevelop.lua"), "utf8");
    const block = src.split("-- BEGIN ALLOWLIST")[1]!.split("-- END ALLOWLIST")[0]!;
    const numeric = Object.fromEntries([...block.matchAll(/^\s{2}(\w+) = \{ (-?[\d.]+), (-?[\d.]+) \},$/gm)].map((m) => [m[1]!, [Number(m[2]), Number(m[3])]]));
    expect(numeric).toEqual(NUMERIC_SETTINGS);
    const list = (name: string) => [...(block.match(new RegExp(`M\\.${name} = \\{([^}]*)\\}`))![1]!.matchAll(/(\w+) = true/g))].map((m) => m[1]).sort();
    expect(list("BOOLEAN")).toEqual([...BOOLEAN_SETTINGS].sort());
    expect(list("STRING")).toEqual(Object.keys(STRING_SETTINGS).sort());
    expect(list("CURVE")).toEqual([...CURVE_SETTINGS].sort());
    expect(list("LOCAL")).toEqual(Object.values(LOCAL_KEYS).sort());
  });
});

describe("plugin static security rules", () => {
  const files = luaFiles();
  it("never loads or runs code from strings or files, and never runs shell commands", () => {
    for (const f of files) {
      const code = f.source.replace(/--\[\[[\s\S]*?\]\]/g, "").replace(/--[^\n]*/g, "");
      expect(code, f.name).not.toMatch(/\bloadstring\b|\bloadfile\b|\bdofile\b|\bload\s*\(|\bsetfenv\b|\bgetfenv\b|\bdebug\./);
      expect(code, f.name).not.toMatch(/os\.execute|io\.popen|io\.open|os\.remove|os\.rename|LrTasks\.execute|LrShell|LrFtp|LrSocket/);
      expect(code, f.name).not.toMatch(/LrFileUtils\.(delete|moveToTrash|move|copy|createAllDirectories)|LrSelection\.(deleteRejectedPhotos|deletePhotos)/);
    }
  });
  it("only talks HTTP to 127.0.0.1", () => {
    for (const f of files) {
      for (const m of f.source.matchAll(/LrHttp\.(\w+)/g)) expect(m[1], f.name).toBe("post");
      const code = f.source.replace(/--\[\[[\s\S]*?\]\]/g, "").replace(/--[^\n]*/g, "");
      for (const m of code.matchAll(/https?:\/\/[^"'\s]+/g)) {
        if (f.name === "Info.lua") continue; // LrPluginInfoUrl shown in the Plug-in Manager
        expect(m[0], f.name).toMatch(/^http:\/\/127\.0\.0\.1:$/);
      }
    }
  });
  it("never formats numbers with %d/%i (32-bit C long on Windows Lightroom)", () => {
    for (const f of files) {
      const code = f.source.replace(/--\[\[[\s\S]*?\]\]/g, "").replace(/--[^\n]*/g, "");
      for (const m of code.matchAll(/(?:string\.format|:format)\s*\(\s*("[^"]*"|'[^']*')/g)) expect(m[1], f.name).not.toMatch(/%[-+ 0-9]*[di]/);
    }
  });
  it("calls Lightroom object methods with colon syntax, never pcall(obj.method, obj)", () => {
    for (const f of files) expect(f.source, f.name).not.toMatch(/pcall\(\s*(\w+)\.\w+\s*,\s*\1\b/);
  });
  it("wraps Lightroom calls in LrTasks.pcall (plain pcall cannot yield in Lightroom's Lua 5.1)", () => {
    for (const f of files.filter((x) => /^(Ops|Bridge)/.test(x.name))) {
      const code = f.source.replace(/--\[\[[\s\S]*?\]\]/g, "").replace(/--[^\n]*/g, "");
      expect(code, f.name).not.toMatch(/(?<![.\w])pcall\(function/);
    }
  });
  it("requires only its own modules", () => {
    const own = new Set(files.map((f) => f.name.replace(/\.lua$/, "")));
    for (const f of files) for (const m of f.source.matchAll(/require\s*\(?\s*["']([^"']+)["']/g)) expect(own.has(m[1]!), `${f.name} requires ${m[1]}`).toBe(true);
  });
  it("accepting requests is switched off at every Lightroom start", () => {
    const init = readFileSync(join(PLUGIN_DIR, "Init.lua"), "utf8");
    expect(init).toMatch(/Core\.setAccept\(false\)/);
  });
});
