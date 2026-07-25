import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { deckTranscodePlugin } from "./deckTranscodePlugin";
import type { ToolRunner } from "./transcode";

type ConfigHook = (config: { root?: string; define?: Record<string, string> }) => Promise<void>;
type ResolveIdHook = (source: string, importer?: string) => Promise<string | null>;

/** A runner that writes an 80-byte packed file at the output path and succeeds. */
const okRunner: ToolRunner = async (_tool, args) => {
  const output = args[args.length - 1];
  writeFileSync(output, Buffer.alloc(80));
  return { ok: true, stderr: "" };
};

const failRunner: ToolRunner = async () => ({ ok: false, stderr: "boom" });

/**
 * Build a temp deck root with a sidecar, a master image, and a markdown
 * file, plus a nested `webapp/` standing in for vite's `config.root` —
 * decks/ lives beside webapp/, one level up, matching the real repo layout.
 */
async function makeRoot(sidecar: unknown): Promise<string> {
  const parent = await mkdtemp(path.join(os.tmpdir(), "shuttle-transcode-"));
  const configRoot = path.join(parent, "webapp");
  await mkdir(configRoot, { recursive: true });
  const assets = path.join(parent, "decks", "fixture", "assets");
  await mkdir(assets, { recursive: true });
  await writeFile(
    path.join(parent, "decks", "fixture", "deck.export.json"),
    JSON.stringify(sidecar),
  );
  await writeFile(path.join(assets, "plate.png"), Buffer.alloc(1000));
  await writeFile(path.join(assets, "notes.md"), "# notes\n");
  return configRoot;
}

const VALID_SIDECAR = { version: 1, image: { codec: "webp", quality: 80 } };

describe("deckTranscodePlugin", () => {
  it("bakes settings and master weights into the define", async () => {
    const root = await makeRoot(VALID_SIDECAR);
    const plugin = deckTranscodePlugin("fixture", okRunner);
    const config = plugin.config as ConfigHook;

    const cfg: { root?: string; define?: Record<string, string> } = { root, define: {} };
    await config(cfg);

    expect(JSON.parse(cfg.define!.__SHUTTLE_EXPORT_SETTINGS__)).toEqual({
      settings: { version: 1, image: { codec: "webp", quality: 80 } },
      masterBytes: { "plate.png": 1000 },
    });
  });

  it("bakes a borrowed deck's own asset weight too, not just the exporting deck's", async () => {
    const root = await makeRoot(VALID_SIDECAR);
    const borrowedAssets = path.join(root, "..", "decks", "borrowed", "assets");
    await mkdir(borrowedAssets, { recursive: true });
    await writeFile(path.join(borrowedAssets, "cargo.png"), Buffer.alloc(500));

    const plugin = deckTranscodePlugin("fixture", okRunner);
    const config = plugin.config as ConfigHook;

    const cfg: { root?: string; define?: Record<string, string> } = { root, define: {} };
    await config(cfg);

    expect(JSON.parse(cfg.define!.__SHUTTLE_EXPORT_SETTINGS__)).toEqual({
      settings: { version: 1, image: { codec: "webp", quality: 80 } },
      masterBytes: { "plate.png": 1000, "cargo.png": 500 },
    });
  });

  it("throws when the sidecar is malformed", async () => {
    const root = await makeRoot({ version: 9 });
    const plugin = deckTranscodePlugin("fixture", okRunner);
    const config = plugin.config as ConfigHook;

    await expect(config({ root, define: {} })).rejects.toThrow(/not a valid export sidecar/);
  });

  it("bakes pass-through settings (never null) and leaves resolveId inert when no sidecar exists anywhere", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "shuttle-transcode-"));
    const plugin = deckTranscodePlugin("fixture", okRunner);
    const config = plugin.config as ConfigHook;
    const resolveId = plugin.resolveId as ResolveIdHook;

    const cfg: { root?: string; define?: Record<string, string> } = { root, define: {} };
    await config(cfg);

    // Baked, not null: an exported artifact must never fall back to the
    // dev-only live-fetch path (decks/README.md; usePackedReadout.ts) just
    // because the deck it's built from happens to carry no sidecar.
    expect(JSON.parse(cfg.define!.__SHUTTLE_EXPORT_SETTINGS__)).toEqual({
      settings: { version: 1 },
      masterBytes: {},
    });
    expect(
      await resolveId("../assets/plate.png", path.join(root, "..", "decks", "fixture", "slides", "cargo.ts")),
    ).toBeNull();
  });

  it("redirects a packable master to its cached packed twin", async () => {
    const root = await makeRoot(VALID_SIDECAR);
    const plugin = deckTranscodePlugin("fixture", okRunner);
    const config = plugin.config as ConfigHook;
    const resolveId = plugin.resolveId as ResolveIdHook;

    await config({ root, define: {} });
    const resolved = await resolveId(
      "../assets/plate.png",
      path.join(root, "..", "decks", "fixture", "slides", "cargo.ts"),
    );

    const cacheDir = path.resolve(root, "node_modules", ".cache", "shuttle-transcode");
    expect(resolved).not.toBeNull();
    expect(resolved!.startsWith(cacheDir + path.sep)).toBe(true);
    expect(resolved!.endsWith("plate.webp")).toBe(true);
  });

  it("redirects a ?query-suffixed master instead of silently shipping it", async () => {
    const root = await makeRoot(VALID_SIDECAR);
    const plugin = deckTranscodePlugin("fixture", okRunner);
    const config = plugin.config as ConfigHook;
    const resolveId = plugin.resolveId as ResolveIdHook;

    await config({ root, define: {} });
    const resolved = await resolveId(
      "../assets/plate.png?url",
      path.join(root, "..", "decks", "fixture", "slides", "cargo.ts"),
    );

    const cacheDir = path.resolve(root, "node_modules", ".cache", "shuttle-transcode");
    expect(resolved).not.toBeNull();
    expect(resolved!.startsWith(cacheDir + path.sep)).toBe(true);
    expect(resolved!.endsWith("plate.webp")).toBe(true);
  });

  it("returns null for pass-through kinds and for sources outside the assets dir", async () => {
    const root = await makeRoot(VALID_SIDECAR);
    const plugin = deckTranscodePlugin("fixture", okRunner);
    const config = plugin.config as ConfigHook;
    const resolveId = plugin.resolveId as ResolveIdHook;

    await config({ root, define: {} });
    const importer = path.join(root, "..", "decks", "fixture", "slides", "cargo.ts");

    expect(await resolveId("../assets/notes.md", importer)).toBeNull();
    expect(await resolveId("./format", importer)).toBeNull();
  });

  it("packs a borrowed deck's own asset by ITS OWN sidecar, not the exporting deck's", async () => {
    // A materialized slide (decks/README.md) keeps its asset import relative
    // to ITS OWN deck folder, not the exporting one — "borrowed" here means
    // the importer lives under a sibling decks/<id>/ entirely. The borrowed
    // deck's sidecar (avif) deliberately differs from the exporting deck's
    // own (webp, from makeRoot) so a wrong-owner lookup would be caught.
    const root = await makeRoot(VALID_SIDECAR);
    const borrowedDir = path.join(root, "..", "decks", "borrowed");
    const borrowedAssets = path.join(borrowedDir, "assets");
    await mkdir(borrowedAssets, { recursive: true });
    await writeFile(path.join(borrowedAssets, "cargo.png"), Buffer.alloc(500));
    await writeFile(
      path.join(borrowedDir, "deck.export.json"),
      JSON.stringify({ version: 1, image: { codec: "avif", quality: 60 } }),
    );

    const plugin = deckTranscodePlugin("fixture", okRunner);
    const config = plugin.config as ConfigHook;
    const resolveId = plugin.resolveId as ResolveIdHook;

    await config({ root, define: {} });
    const resolved = await resolveId(
      "../assets/cargo.png",
      path.join(root, "..", "decks", "borrowed", "slides", "cargo.ts"),
    );

    const cacheDir = path.resolve(root, "node_modules", ".cache", "shuttle-transcode");
    expect(resolved).not.toBeNull();
    expect(resolved!.startsWith(cacheDir + path.sep)).toBe(true);
    expect(resolved!.endsWith("cargo.avif")).toBe(true);
  });

  it("packs a borrowed asset by its owner's sidecar even when the exporting deck has none of its own", async () => {
    // The production shape this guards: drawn-overview (no deck.export.json)
    // borrows freight's (which has one) reel/stills — the borrowed cargo
    // must still transcode, per the owner's settings, with no sidecar on
    // the exporting side at all.
    const parent = await mkdtemp(path.join(os.tmpdir(), "shuttle-transcode-"));
    const configRoot = path.join(parent, "webapp");
    await mkdir(configRoot, { recursive: true });
    await mkdir(path.join(parent, "decks", "bare"), { recursive: true });
    const ownerAssets = path.join(parent, "decks", "owner", "assets");
    await mkdir(ownerAssets, { recursive: true });
    await writeFile(path.join(ownerAssets, "cargo.png"), Buffer.alloc(500));
    await writeFile(path.join(parent, "decks", "owner", "deck.export.json"), JSON.stringify(VALID_SIDECAR));

    const plugin = deckTranscodePlugin("bare", okRunner);
    const config = plugin.config as ConfigHook;
    const resolveId = plugin.resolveId as ResolveIdHook;

    await config({ root: configRoot, define: {} });
    const resolved = await resolveId(
      "../assets/cargo.png",
      path.join(parent, "decks", "owner", "slides", "cargo.ts"),
    );

    const cacheDir = path.resolve(configRoot, "node_modules", ".cache", "shuttle-transcode");
    expect(resolved).not.toBeNull();
    expect(resolved!.startsWith(cacheDir + path.sep)).toBe(true);
    expect(resolved!.endsWith("cargo.webp")).toBe(true);
  });

  it("returns null for a path outside decks/ entirely", async () => {
    const root = await makeRoot(VALID_SIDECAR);
    const plugin = deckTranscodePlugin("fixture", okRunner);
    const config = plugin.config as ConfigHook;
    const resolveId = plugin.resolveId as ResolveIdHook;

    await config({ root, define: {} });

    expect(await resolveId("../../elsewhere/plate.png", path.join(root, "src", "app.ts"))).toBeNull();
  });

  it("throws when the runner fails, so the build never silently ships masters", async () => {
    const root = await makeRoot(VALID_SIDECAR);
    const plugin = deckTranscodePlugin("fixture", failRunner);
    const config = plugin.config as ConfigHook;
    const resolveId = plugin.resolveId as ResolveIdHook;

    await config({ root, define: {} });
    await expect(
      resolveId("../assets/plate.png", path.join(root, "..", "decks", "fixture", "slides", "cargo.ts")),
    ).rejects.toThrow(/transcode failed for plate\.png: boom/);
  });
});
