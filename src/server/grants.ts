/**
 * Folder grants: lets the user give the AI access to a folder of their choice at run time.
 * The server refuses system, hidden and credential locations; Lightroom then shows the
 * exact folder in a dialog and nothing is granted until the user clicks Approve. Grants are saved in
 * config.json and can be revoked with folder_revoke or by editing config.json.
 */
import { existsSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";
import type { Config, Home, Purpose } from "./home.js";
import { expandHome, PathDenied } from "./paths.js";

/** Purposes a grant may cover. */
export const GRANTABLE = ["media", "output"] as const;
export type GrantPurpose = (typeof GRANTABLE)[number];

/** Upper bound of folders per purpose, so a runaway client cannot grow the list without limit. */
export const MAX_ROOTS_PER_PURPOSE = 50;

const isWin = process.platform === "win32";
const norm = (p: string) => (isWin ? p.toLowerCase() : p);
const withSep = (p: string) => (p.endsWith(sep) ? p : p + sep);
const inside = (child: string, parent: string) => norm(child) === norm(parent) || norm(child).startsWith(norm(withSep(parent)));

function realOrSelf(p: string): string {
  try {
    return realpathSync.native(p);
  } catch {
    return p;
  }
}

/** Locations that may never be granted, nor anything inside them. */
function blockedInside(home: Home): string[] {
  const h = homedir();
  const list = [home.dir, join(h, "AppData"), join(h, "Library")];
  if (isWin) {
    const sys = process.env.SystemRoot ?? "C:\\Windows";
    list.push(sys, process.env.ProgramFiles ?? "C:\\Program Files", process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)",
      process.env.ProgramData ?? "C:\\ProgramData");
    if (process.env.APPDATA) list.push(process.env.APPDATA);
    if (process.env.LOCALAPPDATA) list.push(process.env.LOCALAPPDATA);
  } else {
    list.push("/System", "/Library", "/usr", "/bin", "/sbin", "/etc", "/private/etc", "/dev", "/proc", "/boot", "/root");
  }
  return list.map((p) => realOrSelf(resolve(p)));
}

/** Locations that may not be granted as a whole because they contain blocked places (the home folder, the private folder). */
function blockedContaining(home: Home): string[] {
  return [realOrSelf(resolve(homedir())), realOrSelf(resolve(home.dir))];
}

/**
 * Validates a folder the AI asks to be granted and returns its real path. Throws PathDenied with a
 * plain reason (no other paths are revealed).
 */
export function validateGrantFolder(home: Home, input: string): string {
  if (typeof input !== "string" || input.length === 0 || input.length > 1024 || input.includes("\0")) throw new PathDenied("Invalid folder");
  const expanded = expandHome(input.trim());
  if (!isAbsolute(expanded)) throw new PathDenied("Use an absolute folder path");
  const lexical = resolve(expanded);
  if (!existsSync(lexical)) throw new PathDenied("Folder not found");
  const target = realOrSelf(lexical);
  if (!statSync(target).isDirectory()) throw new PathDenied("This is a file; give the folder that contains it");
  if (dirname(target) === target) throw new PathDenied("A whole drive or the file-system root cannot be granted; choose a folder inside it");
  const parts = target.split(/[\\/]+/).filter(Boolean);
  if (parts.some((s) => s.startsWith(".") || s.startsWith("$"))) throw new PathDenied("Hidden and system folders cannot be granted");
  for (const b of blockedInside(home)) if (inside(target, b)) throw new PathDenied("System, application-data and credential folders cannot be granted");
  for (const b of blockedContaining(home)) if (inside(b, target)) throw new PathDenied("This folder contains your home or settings folder; choose a narrower folder inside it");
  return target;
}

export function normalizePurposes(input: unknown): GrantPurpose[] {
  const list = Array.isArray(input) && input.length > 0 ? input : [...GRANTABLE];
  const out = [...new Set(list.map(String))];
  for (const p of out) if (!(GRANTABLE as readonly string[]).includes(p)) throw new PathDenied(`Purpose ${p} cannot be granted`);
  return out as GrantPurpose[];
}

/** Adds the folder to the given purposes; returns the purposes it was newly added to. */
export function addGrant(cfg: Config, folder: string, purposes: GrantPurpose[]): GrantPurpose[] {
  const added: GrantPurpose[] = [];
  for (const p of purposes) {
    const roots = cfg.roots[p as Purpose];
    if (roots.some((r) => norm(realOrSelf(resolve(expandHome(r)))) === norm(folder))) continue;
    if (roots.length >= MAX_ROOTS_PER_PURPOSE) throw new PathDenied(`Too many ${p} folders; revoke some first`);
    // Replace the array instead of pushing: zod hands out shared default arrays.
    cfg.roots[p as Purpose] = [...roots, folder];
    added.push(p);
  }
  return added;
}

/** Removes the folder from the given purposes; returns the purposes it was removed from. */
export function removeGrant(cfg: Config, folder: string, purposes: GrantPurpose[]): GrantPurpose[] {
  const target = norm(realOrSelf(resolve(expandHome(folder))));
  const removed: GrantPurpose[] = [];
  for (const p of purposes) {
    const before = cfg.roots[p as Purpose].length;
    cfg.roots[p as Purpose] = cfg.roots[p as Purpose].filter((r) => norm(realOrSelf(resolve(expandHome(r)))) !== target);
    if (cfg.roots[p as Purpose].length !== before) removed.push(p);
  }
  return removed;
}
