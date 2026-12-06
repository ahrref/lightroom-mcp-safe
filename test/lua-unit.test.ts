import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { expect, it } from "vitest";
import { PLUGIN_DIR, ROOT } from "./helpers.js";

const haveLua = spawnSync("lua5.1", ["-v"]).status === 0;

it.skipIf(!haveLua)("Lua plugin unit checks pass under Lua 5.1 (the version Lightroom uses)", () => {
  const r = spawnSync("lua5.1", [join(ROOT, "test/lua/unit.lua"), PLUGIN_DIR], { encoding: "utf8" });
  expect(r.stderr).toBe("");
  expect(r.stdout).toMatch(/^OK \d+/);
});

it.skipIf(!haveLua)("every plugin file compiles with luac 5.1", () => {
  const files = ["Base64", "Bridge", "Core", "Crypto", "Info", "Init", "Json", "MenuStart", "MenuStatus", "MenuStop", "OpsCatalog", "OpsDevelop",
    "OpsExport", "OpsOrganize", "PluginInfoProvider", "Sha256", "Shutdown", "Status"].map((f) => join(PLUGIN_DIR, `${f}.lua`));
  const r = spawnSync("luac5.1", ["-p", ...files], { encoding: "utf8" });
  expect(r.status, r.stderr).toBe(0);
});
