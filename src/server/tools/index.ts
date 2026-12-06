import { CATALOG_TOOLS, ORGANIZE_TOOLS } from "./catalog.js";
import { DEVELOP_TOOLS, EXPORT_TOOLS, MASK_TOOLS } from "./develop.js";
import type { ToolDef } from "./types.js";

export const ALL_TOOLS: ToolDef[] = [...CATALOG_TOOLS, ...ORGANIZE_TOOLS, ...DEVELOP_TOOLS, ...MASK_TOOLS, ...EXPORT_TOOLS];

export const TOOLS_BY_NAME = new Map(ALL_TOOLS.map((t) => [t.name, t]));

/** Tools allowed inside batch_run: write-level, no image output, no export (one export per call). */
export const BATCHABLE = ALL_TOOLS.filter((t) => t.level === "write" && !t.post && t.name !== "export_photos" && t.name !== "module_switch")
  .map((t) => t.name) as [string, ...string[]];
