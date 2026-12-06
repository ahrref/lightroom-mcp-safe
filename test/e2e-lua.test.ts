/**
 * End to end: MCP client → server (createServer) → real HTTP bridge on 127.0.0.1 → the real Lightroom plugin Lua code
 * running under lua5.1 with mocked Lightroom SDK modules (test/lua/harness.lua). Skipped when lua5.1 or curl is missing.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createServer } from "../src/server/app.js";
import { BridgeServer } from "../src/server/bridge.js";
import { ConfigSchema, ensureHome, homePaths, readSecret, writeConfig, type Home } from "../src/server/home.js";
import { PLUGIN_DIR, ROOT } from "./helpers.js";

const haveLua = spawnSync("lua5.1", ["-v"]).status === 0 && spawnSync("curl", ["--version"]).status === 0;
const d = haveLua ? describe : describe.skip;

let base: string;
let appData: string;
let home: Home;
let bridge: BridgeServer;
let client: Client;
let child: ChildProcess | null;
let media: string;
let output: string;
let outside: string;

type State = {
  confirms: number; native: boolean; lastError: string | null; autoTone: number; masks: string[]; localValues: Record<string, number>;
  exports: Array<Record<string, unknown>>; inverted?: string;
  photos: Array<{ id: string; rating: number | null; pick: number; label: string; title?: string; dev: Record<string, unknown>; snapshots: string[]; kw: string }>;
};

async function boot(opts: { approve?: boolean; accept?: boolean; native?: boolean; secretOverride?: string; bulk?: number; skew?: number; cfg?: Record<string, unknown> } = {}) {
  writeConfig(home, ConfigSchema.parse({ roots: { media: [media], output: [output] }, approvalTimeoutMs: 10_000, bulkApprovalThreshold: opts.bulk ?? 50, ...(opts.cfg ?? {}) }));
  bridge = new BridgeServer(home, () => undefined, 300);
  await bridge.start(0);
  let pluginAppData = appData;
  if (opts.secretOverride) {
    pluginAppData = join(base, "other");
    mkdirSync(join(pluginAppData, "lr-mcp-safe"), { recursive: true });
    writeFileSync(join(pluginAppData, "lr-mcp-safe", "secret.key"), opts.secretOverride);
  }
  const server = createServer({ home, bridge });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  client = new Client({ name: "e2e", version: "0" });
  await client.connect(b);
  child = spawn("lua5.1", [join(ROOT, "test/lua/harness.lua"), PLUGIN_DIR, String(bridge.port), pluginAppData, join(base, "stop"), join(base, "state.json"),
    opts.approve === false ? "0" : "1", opts.native ? "1" : "0"], { env: { ...process.env, ACCEPT: opts.accept === false ? "0" : "1", SKEW_SECONDS: String(opts.skew ?? 0) }, stdio: ["ignore", "ignore", "pipe"] });
  child.stderr!.on("data", (x) => process.stderr.write(`[lua] ${x}`));
}

async function waitConnected(ms = 10_000) {
  const t0 = Date.now();
  while (!bridge.connected()) {
    if (Date.now() - t0 > ms) throw new Error("plugin did not connect");
    await new Promise((r) => setTimeout(r, 50));
  }
}

async function finish(): Promise<State> {
  writeFileSync(join(base, "stop"), "1");
  await new Promise<void>((resolve) => {
    if (!child || child.exitCode !== null) return resolve();
    child.on("exit", () => resolve());
  });
  child = null;
  return JSON.parse(readFileSync(join(base, "state.json"), "utf8")) as State;
}

const call = async (name: string, args: Record<string, unknown> = {}) => {
  const r = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: Array<{ type: string; text?: string; data?: string }> };
  const text = r.content.find((c) => c.type === "text")?.text ?? "";
  return { r, text, json: (() => { try { return JSON.parse(text) as Record<string, unknown>; } catch { return {}; } })(), isError: !!r.isError };
};

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "lrms-e2e-"));
  appData = join(base, "appdata");
  home = homePaths(join(appData, "lr-mcp-safe"));
  ensureHome(home);
  media = join(base, "media");
  output = join(base, "output");
  outside = join(base, "outside");
  for (const p of [media, output, outside]) mkdirSync(p);
  writeFileSync(join(media, "new.jpg"), "x");
  child = null;
});

afterEach(async () => {
  if (child && child.exitCode === null) child.kill();
  await client?.close().catch(() => undefined);
  await bridge?.stop();
  rmSync(base, { recursive: true, force: true });
});

d("end to end with the real Lua plugin", () => {
  it("connects, reads, edits, masks, previews and exports through MCP", async () => {
    await boot();
    await waitConnected();
    const st = await call("lr_status");
    expect(st.json.data).toMatchObject({ ready: true, lightroom: { lrVersion: "16.0 (mock)", acceptingRequests: true, catalog: "My Catalog.lrcat" } });
    expect(st.text).not.toContain("/Users/test");

    const found = await call("photos_search", { minRating: 3, sort: "rating" });
    const list = (found.json.data as { photos: Array<{ id: string; rating: number }> }).photos;
    expect(list.map((p) => p.id)).toEqual(["UUID-0002-AAAA", "UUID-0005-AAAA", "UUID-0001-AAAA"]);
    expect(found.text).toContain("untrusted content");

    const info = await call("photo_info", { photo: "UUID-0001-AAAA" });
    expect(info.json.data).toMatchObject({ fileName: "IMG_0001.CR3", type: "RAW", camera: "Canon EOS R5", width: 6000, develop: { Exposure2012: 0 } });
    expect((await call("develop_get", { photo: "UUID-0001-AAAA" })).json.data).toMatchObject({ raw: true });

    const byKw = await call("photos_search", { keyword: "wedding", fileType: "raw" });
    expect((byKw.json.data as { total: number }).total).toBe(2);

    expect((await call("photo_set_rating", { photos: ["UUID-0003-AAAA"], rating: 4 })).isError).toBe(false);
    expect((await call("photo_set_flag", { photos: ["UUID-0004-AAAA"], flag: "reject" })).isError).toBe(false);
    expect((await call("photo_set_metadata", { photos: ["UUID-0001-AAAA"], title: "العروس" })).isError).toBe(false);
    expect((await call("keywords_add", { photos: ["UUID-0001-AAAA"], keywords: ["Events > Wedding 2026"] })).isError).toBe(false);

    const basic = await call("develop_basic", { photos: ["UUID-0001-AAAA", "UUID-0003-AAAA"], exposure: 0.5, temperature: 20, tint: 5 });
    expect(basic.isError).toBe(false);
    expect((basic.json.data as { snapshots: number; notes: string[] }).snapshots).toBe(2);
    expect((basic.json.data as { notes: string[] }).notes.join(" ")).toMatch(/Relative temperature skipped on raw/);

    const bad = await call("develop_set", { settings: { Exposure2012: 0.2, EvilKey: 1 } });
    expect(bad.isError).toBe(true);
    expect(bad.text).toMatch(/BAD_ARGS/);

    const prev = await call("photo_preview", { photo: "UUID-0002-AAAA" });
    expect(prev.r.content[0]).toMatchObject({ type: "image", mimeType: "image/jpeg" });
    expect(Buffer.from(prev.r.content[0]!.data!, "base64").subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));

    const mask = await call("mask_create", { photo: "UUID-0001-AAAA", type: "background", exposure: -0.3, saturation: -10 });
    expect(mask.isError).toBe(false);
    expect(await call("develop_auto", { photos: ["UUID-0005-AAAA"] }).then((x) => x.isError)).toBe(false);
    expect(await call("develop_crop", { photos: ["UUID-0002-AAAA"], aspect: "4:5" }).then((x) => x.isError)).toBe(false);

    const exp = await call("export_photos", { photos: ["UUID-0001-AAAA", "UUID-0002-AAAA"], folder: output, resize: { mode: "longEdge", value: 1080 }, quality: 85 });
    expect(exp.json.data).toMatchObject({ exported: 2, files: ["out_1.jpg", "out_2.jpg"] });
    expect(exp.text).not.toContain(base);

    const denied = await call("export_photos", { folder: outside });
    expect(denied.isError).toBe(true);
    expect(denied.text).toMatch(/PATH_DENIED/);

    const batch = await call("batch_run", { steps: [{ tool: "photo_set_label", args: { photos: ["UUID-0002-AAAA"], label: "purple" } }, { tool: "photo_set_rating", args: { photos: ["UUID-0002-AAAA"], rating: 1 } }] });
    expect((batch.json.data as { steps: Array<{ ok: boolean }> }).steps.every((s) => s.ok)).toBe(true);

    const s = await finish();
    const byId = Object.fromEntries(s.photos.map((p) => [p.id, p]));
    expect(byId["UUID-0003-AAAA"]!.rating).toBe(4);
    expect(byId["UUID-0004-AAAA"]!.pick).toBe(-1);
    expect(byId["UUID-0001-AAAA"]!.title).toBe("العروس");
    expect(byId["UUID-0001-AAAA"]!.kw).toContain("Wedding 2026");
    expect(byId["UUID-0001-AAAA"]!.dev).toMatchObject({ Exposure2012: 0.5, Tint: 5, WhiteBalance: "Custom" });
    expect(byId["UUID-0001-AAAA"]!.dev.IncrementalTemperature).toBeUndefined();
    expect(byId["UUID-0003-AAAA"]!.dev).toMatchObject({ Exposure2012: 0.5, IncrementalTemperature: 20, IncrementalTint: 5 });
    expect(byId["UUID-0001-AAAA"]!.snapshots).toEqual(["Before AI edit"]);
    expect(byId["UUID-0002-AAAA"]!.dev).toMatchObject({ HasCrop: true, CropTop: 0, CropBottom: 1 });
    expect(byId["UUID-0002-AAAA"]!.label).toBe("purple");
    expect(byId["UUID-0002-AAAA"]!.rating).toBe(1);
    expect(s.masks).toEqual(["aiSelection/subject"]);
    expect(s.inverted).toBe("MASK-1");
    expect(s.localValues).toEqual({ local_Exposure: -0.3, local_Saturation: -10 });
    expect(s.autoTone).toBe(1);
    expect(s.exports).toHaveLength(1);
    expect(s.exports[0]).toMatchObject({ LR_format: "JPEG", LR_jpeg_quality: 0.85, LR_collisionHandling: "rename", LR_removeLocationMetadata: true, LR_size_maxWidth: 1080 });
    expect(s.confirms).toBe(0);

    // The pairing key never reaches the client or the audit log.
    const secret = readSecret(home);
    expect(readFileSync(home.auditFile, "utf8")).not.toContain(secret);
  }, 60_000);

  it("dangerous and bulk operations wait for Approve, and a denial stops them", async () => {
    await boot({ approve: false, bulk: 2 });
    await waitConnected();
    const imp = await call("photos_import", { paths: [join(media, "new.jpg")] });
    expect(imp.isError).toBe(true);
    expect(imp.text).toMatch(/DENIED/);
    const bulk = await call("photo_set_rating", { photos: ["UUID-0001-AAAA", "UUID-0002-AAAA", "UUID-0003-AAAA"], rating: 1 });
    expect(bulk.text).toMatch(/DENIED/);
    const small = await call("photo_set_rating", { photos: ["UUID-0001-AAAA"], rating: 1 });
    expect(small.isError).toBe(false);
    const grant = await call("folder_grant", { path: outside });
    expect(grant.text).toMatch(/DENIED/);
    const s = await finish();
    expect(s.confirms).toBe(3);
    expect(s.photos.find((p) => p.id === "UUID-0002-AAAA")!.rating).toBe(5);
    expect(s.photos).toHaveLength(5);
  }, 60_000);

  it("approved imports and folder grants go through", async () => {
    await boot({ approve: true });
    await waitConnected();
    const imp = await call("photos_import", { paths: [join(media, "new.jpg")] });
    expect(imp.json.data).toMatchObject({ imported: 1 });
    const grant = await call("folder_grant", { path: outside, purposes: ["output"] });
    expect(grant.json.data).toMatchObject({ added: ["output"] });
    const exp = await call("export_photos", { photos: ["UUID-0001-AAAA"], folder: outside });
    expect(exp.isError).toBe(false);
    const s = await finish();
    expect(s.confirms).toBe(2);
    expect(s.photos).toHaveLength(6);
  }, 60_000);

  it("with import and grant approvals switched off they run without a dialog, other dangerous operations still ask", async () => {
    await boot({ approve: false, cfg: { approvalForImport: false, approvalForGrants: false } });
    await waitConnected();
    const imp = await call("photos_import", { paths: [join(media, "new.jpg")] });
    expect(imp.json.data).toMatchObject({ imported: 1 });
    const grant = await call("folder_grant", { path: outside, purposes: ["output"] });
    expect(grant.json.data).toMatchObject({ added: ["output"] });
    const reset = await call("develop_reset", { photos: ["UUID-0001-AAAA"] });
    expect(reset.text).toMatch(/DENIED/);
    const rem = await call("photos_remove_from_catalog", { photos: ["UUID-0001-AAAA"] });
    expect(rem.text).toMatch(/DENIED/);
    const s = await finish();
    expect(s.confirms).toBe(2);
  }, 60_000);

  it("with remove approval switched off, removing from the catalog runs without a dialog and reset still asks", async () => {
    await boot({ approve: false, cfg: { approvalForRemove: false } });
    await waitConnected();
    const rem = await call("photos_remove_from_catalog", { photos: ["UUID-0001-AAAA"] });
    expect(rem.isError).toBe(false);
    const reset = await call("develop_reset", { photos: ["UUID-0002-BBBB"] });
    expect(reset.text).toMatch(/DENIED/);
    const s = await finish();
    expect(s.confirms).toBe(1);
  }, 60_000);

  it("reports not accepting when the kill switch is off, and runs nothing", async () => {
    await boot({ accept: false });
    await waitConnected();
    const st = await call("lr_status");
    expect(st.json.data).toMatchObject({ ready: false });
    expect(String((st.json.data as { problem: string }).problem)).toMatch(/not accepting/);
    const r = await call("photo_set_rating", { photos: ["UUID-0001-AAAA"], rating: 0 });
    expect(r.isError).toBe(true);
    const s = await finish();
    expect(s.photos[0]!.rating).toBe(3);
  }, 30_000);

  it("a plugin with the wrong pairing key never connects", async () => {
    await boot({ secretOverride: "cd".repeat(32) });
    await new Promise((r) => setTimeout(r, 2500));
    expect(bridge.connected()).toBe(false);
    const st = await call("lr_status");
    expect(String((st.json.data as { problem: string }).problem)).toMatch(/not connected/);
    const s = await finish();
    expect(s.lastError).toMatch(/refused the pairing key|locked|answer/i);
  }, 30_000);

  it("corrects a Lightroom clock that is hours off (local time instead of UTC) and still works", async () => {
    await boot({ skew: 3 * 3600 });
    await waitConnected();
    expect((await call("catalog_info")).json.data).toMatchObject({ photos: 5 });
    expect((await call("photo_set_rating", { photos: ["UUID-0004-AAAA"], rating: 3 })).isError).toBe(false);
    const s = await finish();
    expect(s.photos.find((p) => p.id === "UUID-0004-AAAA")!.rating).toBe(3);
  }, 30_000);

  it("uses Lightroom's native HMAC when it passes the self-test", async () => {
    await boot({ native: true });
    await waitConnected();
    expect((await call("catalog_info")).json.data).toMatchObject({ photos: 5, selected: 1 });
    const s = await finish();
    expect(s.native).toBe(true);
  }, 30_000);
});

it("harness and plugin files exist", () => {
  expect(existsSync(join(PLUGIN_DIR, "Info.lua"))).toBe(true);
});
