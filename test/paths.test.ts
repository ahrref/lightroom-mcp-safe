import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ConfigSchema } from "../src/server/home.js";
import { guardPath, PathDenied, toPluginPath } from "../src/server/paths.js";

let base: string;
let media: string;
let outside: string;

beforeAll(() => {
  base = mkdtempSync(join(tmpdir(), "lrms-paths-"));
  media = join(base, "media");
  outside = join(base, "outside");
  mkdirSync(media);
  mkdirSync(outside);
  writeFileSync(join(media, "photo.jpg"), "x");
  writeFileSync(join(outside, "secret.jpg"), "x");
  writeFileSync(join(media, "id_rsa"), "x");
  try {
    symlinkSync(outside, join(media, "link"));
  } catch {
    // symlinks may be unavailable; the symlink test is then skipped
  }
});
afterAll(() => rmSync(base, { recursive: true, force: true }));

const cfg = () => ConfigSchema.parse({ roots: { media: [media], output: [join(base, "out")] } });

describe("guardPath", () => {
  it("accepts a file inside the root with an allowed extension", () => {
    expect(guardPath(cfg(), "media", join(media, "photo.jpg"), { mustExist: true })).toBe(join(media, "photo.jpg"));
  });
  it("rejects traversal with ..", () => {
    expect(() => guardPath(cfg(), "media", join(media, "..", "outside", "secret.jpg"))).toThrow(PathDenied);
  });
  it("rejects a path outside any root", () => {
    expect(() => guardPath(cfg(), "media", join(outside, "secret.jpg"))).toThrow(/outside the allowed/);
  });
  it("rejects relative paths and null bytes", () => {
    expect(() => guardPath(cfg(), "media", "photo.jpg")).toThrow(/absolute/);
    expect(() => guardPath(cfg(), "media", join(media, "a\0.jpg"))).toThrow(/Invalid/);
  });
  it("rejects disallowed extensions and forbidden names", () => {
    expect(() => guardPath(cfg(), "media", join(media, "run.exe"))).toThrow(/not allowed/);
    expect(() => guardPath(cfg(), "media", join(media, "id_rsa"))).toThrow(/not allowed/);
    expect(() => guardPath(cfg(), "media", join(media, "server.key"))).toThrow(/not allowed/);
  });
  it("rejects symlinks that escape the root", () => {
    if (!existsSync(join(media, "link"))) return; // symlinks unavailable on this file system
    expect(() => guardPath(cfg(), "media", join(media, "link", "secret.jpg"))).toThrow(PathDenied);
  });
  it("explains when no root is configured for a purpose", () => {
    const empty = ConfigSchema.parse({ roots: { media: [media] } });
    expect(() => guardPath(empty, "output", join(media), { directory: true })).toThrow(/No allowed folders/);
  });
  it("accepts raw formats for import", () => {
    expect(guardPath(cfg(), "media", join(media, "IMG_0001.CR3"))).toBe(join(media, "IMG_0001.CR3"));
    expect(guardPath(cfg(), "media", join(media, "a.dng"))).toBe(join(media, "a.dng"));
  });
  it("directory mode accepts the root itself and sub-folders, not files", () => {
    expect(guardPath(cfg(), "media", media, { directory: true, mustExist: true })).toBe(media);
    expect(() => guardPath(cfg(), "media", join(media, "nope"), { directory: true, mustExist: true })).toThrow(/Folder not found/);
  });
  it("mustExist reports missing files without leaking the path", () => {
    expect(() => guardPath(cfg(), "media", join(media, "missing.jpg"), { mustExist: true })).toThrow(/^File not found$/);
  });
  it("toPluginPath uses forward slashes", () => {
    expect(toPluginPath("C:\\Users\\a\\b.jpg")).toBe("C:/Users/a/b.jpg");
  });
});
