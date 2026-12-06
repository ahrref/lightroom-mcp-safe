import { existsSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, extname, isAbsolute, resolve, sep } from "node:path";
import type { Config, Purpose } from "./home.js";

export class PathDenied extends Error {
  readonly code = "PATH_DENIED";
}

/** Photo and video formats Lightroom Classic can import; exports are written by Lightroom itself into a folder. */
export const EXTENSIONS: Record<Purpose, string[]> = {
  media: [".jpg", ".jpeg", ".tif", ".tiff", ".png", ".psd", ".psb", ".heic", ".heif", ".avif", ".jxl", ".webp", ".dng",
    ".cr2", ".cr3", ".crw", ".nef", ".nrw", ".arw", ".srf", ".sr2", ".orf", ".raf", ".rw2", ".rwl", ".pef", ".srw", ".3fr",
    ".fff", ".iiq", ".mos", ".x3f", ".gpr", ".erf", ".mef", ".mrw", ".dcr", ".kdc", ".mp4", ".mov", ".m4v", ".avi"],
  output: [],
};

/** Files that must never be touched even inside an allowed folder. */
const FORBIDDEN_NAMES = /^(\.env|\.htaccess|wp-config\.php|id_rsa|id_ed25519|.*\.(pem|key|p12|pfx|kdbx))$/i;

export function expandHome(p: string): string {
  return p === "~" || p.startsWith("~/") || p.startsWith("~\\") ? homedir() + p.slice(1) : p;
}

function real(p: string): string {
  return realpathSync.native(p);
}

/** Resolves symlinks of the deepest existing ancestor, so a link cannot point outside the root. */
function realish(p: string): string {
  let cur = p;
  const tail: string[] = [];
  while (!existsSync(cur)) {
    const parent = dirname(cur);
    if (parent === cur) break;
    tail.unshift(basename(cur));
    cur = parent;
  }
  return resolve(existsSync(cur) ? real(cur) : cur, ...tail);
}

function norm(p: string): string {
  return process.platform === "win32" ? p.toLowerCase() : p;
}

export function rootsFor(config: Config, purpose: Purpose): string[] {
  return config.roots[purpose].map((r) => realish(resolve(expandHome(r))));
}

/**
 * Checks that a user-supplied path lies inside one of the configured folders for that purpose,
 * after resolving "..", "~" and symlinks, and that its extension is allowed. Returns the real path.
 * With `directory: true` the path must be a folder inside a root (no extension check).
 */
export function guardPath(
  config: Config,
  purpose: Purpose,
  input: string,
  opts: { mustExist?: boolean; extensions?: string[]; directory?: boolean } = {},
): string {
  if (typeof input !== "string" || input.length === 0 || input.length > 4096 || input.includes("\0")) {
    throw new PathDenied("Invalid path");
  }
  const expanded = expandHome(input);
  if (!isAbsolute(expanded)) throw new PathDenied("Use an absolute path");
  const target = realish(resolve(expanded));
  const roots = rootsFor(config, purpose);
  if (roots.length === 0) throw new PathDenied(`No allowed folders are configured for ${purpose}. Ask for one with folder_grant, or add one with: node build/setup.js --${purpose} <folder>`);
  const inside = roots.some((root) => {
    const withSep = root.endsWith(sep) ? root : root + sep;
    return norm(target).startsWith(norm(withSep)) || (opts.directory && norm(target) === norm(root));
  });
  if (!inside) throw new PathDenied(`Path is outside the allowed ${purpose} folders. Ask the user for access with folder_grant (they approve it in a dialog in Lightroom)`);
  if (FORBIDDEN_NAMES.test(basename(target))) throw new PathDenied("This file name is not allowed");
  if (!opts.directory) {
    const exts = opts.extensions ?? EXTENSIONS[purpose];
    if (!exts.includes(extname(target).toLowerCase())) throw new PathDenied(`File type ${extname(target) || "(none)"} is not allowed for ${purpose}`);
  }
  if (opts.mustExist && !existsSync(target)) throw new PathDenied(opts.directory ? "Folder not found" : "File not found");
  return target;
}

/** Forward-slash form for the plugin (Lightroom accepts both on Windows). */
export function toPluginPath(p: string): string {
  return p.replace(/\\/g, "/");
}
