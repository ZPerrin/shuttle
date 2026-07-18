---
kind: plan
status: living
updated: 2026-07-18
---

# Export Packing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** UI-driven deck export with per-kind compression settings; decks commit high-quality masters and packing happens at export ([spec](../specs/2026-07-18-export-packing-spec.md)).

**Architecture:** A committed `deck.export.json` sidecar is the settings truth. A dev-server plugin exposes settings read/write, cached real transcodes (for live BOM weights), and export-run. A build plugin swaps master bytes for packed bytes before single-file inlining and bakes the settings + master weights as a define. Freight retools to four slides whose specimens are the deck's own masters.

**Tech Stack:** Vite plugins (serve + build), ffmpeg/cwebp via injectable runner, React 19, Vitest/jsdom.

**Repo conventions that govern every task:** run `npm run gate` before every commit; corpus-count assertions move in the same change as slide-count changes; slide copy is brief and factual (spec §Slide copy tone); re-read files between shell edits and Edit-tool use.

---

### Task 1: Export settings sidecar module

**Files:**
- Create: `src/persistence/exportSidecar.ts`
- Create: `src/persistence/exportSidecar.test.ts`
- Create: `decks/freight/deck.export.json`
- Modify: `src/globals.d.ts`

- [ ] **Step 1: Write the module** (mirrors `layoutSidecar.ts`'s pure-validation posture)

```ts
// src/persistence/exportSidecar.ts
/**
 * The committed packing posture for a deck: decks/<id>/deck.export.json.
 * Absent sidecar or absent kind means pass-through — the build inlines the
 * committed bytes unchanged. Validation is pure so the dev endpoint, the
 * build plugin, and the tests share one gate.
 */
export type ImagePacking = { codec: "webp" | "avif"; quality: number };
export type AudioPacking = { codec: "aac" | "opus"; bitrate: number };
export type VideoPacking = { codec: "h264" | "vp9"; crf: number; maxHeight: number };

export type ExportSettings = {
  version: 1;
  image?: ImagePacking;
  audio?: AudioPacking;
  video?: VideoPacking;
};

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  version: 1,
  image: { codec: "webp", quality: 80 },
  audio: { codec: "aac", bitrate: 64 },
  video: { codec: "h264", crf: 26, maxHeight: 540 },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

function parseImage(value: unknown): ImagePacking | null {
  if (!isRecord(value)) return null;
  if (value.codec !== "webp" && value.codec !== "avif") return null;
  if (!inRange(value.quality, 1, 100)) return null;
  return { codec: value.codec, quality: value.quality };
}

function parseAudio(value: unknown): AudioPacking | null {
  if (!isRecord(value)) return null;
  if (value.codec !== "aac" && value.codec !== "opus") return null;
  if (!inRange(value.bitrate, 32, 320)) return null;
  return { codec: value.codec, bitrate: value.bitrate };
}

function parseVideo(value: unknown): VideoPacking | null {
  if (!isRecord(value)) return null;
  if (value.codec !== "h264" && value.codec !== "vp9") return null;
  if (!inRange(value.crf, 0, 51)) return null;
  if (!inRange(value.maxHeight, 144, 2160)) return null;
  return { codec: value.codec, crf: value.crf, maxHeight: value.maxHeight };
}

/**
 * Null means the value is not a usable sidecar; callers warn and fall back
 * to pass-through. A valid sidecar may still omit kinds (pass-through per kind).
 */
export function parseExportSettings(value: unknown): ExportSettings | null {
  if (!isRecord(value) || value.version !== 1) return null;
  const settings: ExportSettings = { version: 1 };
  if (value.image !== undefined) {
    const image = parseImage(value.image);
    if (!image) return null;
    settings.image = image;
  }
  if (value.audio !== undefined) {
    const audio = parseAudio(value.audio);
    if (!audio) return null;
    settings.audio = audio;
  }
  if (value.video !== undefined) {
    const video = parseVideo(value.video);
    if (!video) return null;
    settings.video = video;
  }
  return settings;
}
```

- [ ] **Step 2: Write the tests**

```ts
// src/persistence/exportSidecar.test.ts
import { describe, expect, it } from "vitest";
import { DEFAULT_EXPORT_SETTINGS, parseExportSettings } from "./exportSidecar";

describe("parseExportSettings", () => {
  it("accepts the default settings round-trip", () => {
    expect(parseExportSettings(JSON.parse(JSON.stringify(DEFAULT_EXPORT_SETTINGS)))).toEqual(
      DEFAULT_EXPORT_SETTINGS,
    );
  });

  it("accepts a sparse sidecar as per-kind pass-through", () => {
    expect(parseExportSettings({ version: 1 })).toEqual({ version: 1 });
    expect(parseExportSettings({ version: 1, image: { codec: "avif", quality: 55 } })).toEqual({
      version: 1,
      image: { codec: "avif", quality: 55 },
    });
  });

  it("rejects wrong versions, codecs, and out-of-range numbers", () => {
    expect(parseExportSettings(null)).toBeNull();
    expect(parseExportSettings({ version: 2 })).toBeNull();
    expect(parseExportSettings({ version: 1, image: { codec: "jpeg", quality: 80 } })).toBeNull();
    expect(parseExportSettings({ version: 1, image: { codec: "webp", quality: 0 } })).toBeNull();
    expect(parseExportSettings({ version: 1, video: { codec: "h264", crf: 90, maxHeight: 540 } })).toBeNull();
    expect(parseExportSettings({ version: 1, audio: { codec: "aac", bitrate: "64" } })).toBeNull();
  });
});
```

- [ ] **Step 3: Commit freight's sidecar and the global declare**

`decks/freight/deck.export.json`:

```json
{
  "version": 1,
  "image": { "codec": "webp", "quality": 80 },
  "audio": { "codec": "aac", "bitrate": 64 },
  "video": { "codec": "h264", "crf": 26, "maxHeight": 540 }
}
```

Append to `src/globals.d.ts` (same guard comment discipline as the existing declares):

```ts
declare const __SHUTTLE_EXPORT_SETTINGS__:
  | { settings: import("./persistence/exportSidecar").ExportSettings; masterBytes: Record<string, number> }
  | null
  | undefined;
```

- [ ] **Step 4: Gate and commit**

Run: `npm run gate` — expect all green (new suite included).

```bash
git add src/persistence/exportSidecar.ts src/persistence/exportSidecar.test.ts decks/freight/deck.export.json src/globals.d.ts
git commit -m "feat(export): the packing sidecar — deck.export.json gets its gate"
```

---

### Task 2: Transcode core

**Files:**
- Create: `src/build/transcode.ts`
- Create: `src/build/transcode.test.ts`

- [ ] **Step 1: Write the module.** Everything that decides *what* to run is pure; the spawn goes through an injectable runner so no test touches ffmpeg.

```ts
// src/build/transcode.ts
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { copyFile, readFile, stat, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import type { ExportSettings } from "../persistence/exportSidecar";

export type AssetKind = "image" | "audio" | "video" | "other";

/** Kind by extension; anything unrecognized passes through untranscoded. */
export function assetKind(fileName: string): AssetKind {
  const ext = path.extname(fileName).toLowerCase();
  if ([".png", ".webp", ".avif"].includes(ext)) return "image";
  if ([".wav", ".m4a", ".opus"].includes(ext)) return "audio";
  if ([".mp4", ".webm"].includes(ext)) return "video";
  return "other";
}

const PACKED_EXT = {
  webp: ".webp",
  avif: ".avif",
  aac: ".m4a",
  opus: ".opus",
  h264: ".mp4",
  vp9: ".webm",
} as const;

/** The per-kind settings that apply to a file, or null for pass-through. */
export function packingFor(fileName: string, settings: ExportSettings) {
  const kind = assetKind(fileName);
  if (kind === "image" && settings.image) return { kind, packing: settings.image } as const;
  if (kind === "audio" && settings.audio) return { kind, packing: settings.audio } as const;
  if (kind === "video" && settings.video) return { kind, packing: settings.video } as const;
  return null;
}

export type ToolCommand = { tool: "cwebp" | "ffmpeg"; args: string[] };

/** The exact bench command for one master → one packed file. */
export function transcodeCommand(
  fileName: string,
  settings: ExportSettings,
  masterPath: string,
  packedPath: string,
): ToolCommand | null {
  const applied = packingFor(fileName, settings);
  if (!applied) return null;
  const { kind, packing } = applied;
  if (kind === "image") {
    if (packing.codec === "webp") {
      return { tool: "cwebp", args: ["-quiet", "-q", String(packing.quality), masterPath, "-o", packedPath] };
    }
    // AVIF via ffmpeg's still-picture AV1; map quality 1–100 onto crf 63–0.
    const crf = Math.round(63 - (packing.quality / 100) * 63);
    return {
      tool: "ffmpeg",
      args: ["-hide_banner", "-loglevel", "error", "-y", "-i", masterPath, "-c:v", "libaom-av1", "-still-picture", "1", "-crf", String(crf), packedPath],
    };
  }
  if (kind === "audio") {
    const codecArgs = packing.codec === "aac" ? ["-c:a", "aac"] : ["-c:a", "libopus"];
    return {
      tool: "ffmpeg",
      args: ["-hide_banner", "-loglevel", "error", "-y", "-i", masterPath, ...codecArgs, "-b:a", `${packing.bitrate}k`, packedPath],
    };
  }
  const codecArgs = packing.codec === "h264" ? ["-c:v", "libx264", "-pix_fmt", "yuv420p"] : ["-c:v", "libvpx-vp9", "-b:v", "0"];
  return {
    tool: "ffmpeg",
    args: [
      "-hide_banner", "-loglevel", "error", "-y", "-i", masterPath,
      ...codecArgs, "-crf", String(packing.crf), "-preset", "slow",
      // Muted loops per doctrine; never upscale, keep even dimensions.
      "-an", "-vf", `scale=-2:'min(ih,${packing.maxHeight})'`,
      packedPath,
    ],
  };
}

/** Packed twin's file name (extension follows the codec). */
export function packedFileName(fileName: string, settings: ExportSettings): string {
  const applied = packingFor(fileName, settings);
  if (!applied) return fileName;
  const base = fileName.slice(0, fileName.length - path.extname(fileName).length);
  return `${base}${PACKED_EXT[applied.packing.codec]}`;
}

export function cacheKey(masterBytes: Buffer | Uint8Array, packing: unknown): string {
  return createHash("sha256")
    .update(masterBytes)
    .update(JSON.stringify(packing))
    .digest("hex")
    .slice(0, 24);
}

export type ToolRunner = (tool: string, args: string[]) => Promise<{ ok: boolean; stderr: string }>;

export const spawnRunner: ToolRunner = (tool, args) =>
  new Promise((resolve) => {
    const child = spawn(tool, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => resolve({ ok: false, stderr: String(error) }));
    child.on("close", (code) => resolve({ ok: code === 0, stderr }));
  });

/** Both bench tools answer a version probe. */
export async function toolsAvailable(runner: ToolRunner = spawnRunner): Promise<boolean> {
  const [ffmpeg, cwebp] = await Promise.all([
    runner("ffmpeg", ["-version"]),
    runner("cwebp", ["-version"]),
  ]);
  return ffmpeg.ok && cwebp.ok;
}

export type PackedResult =
  | { packedPath: string; packedFileName: string; masterBytes: number; packedBytes: number }
  | { error: string };

/**
 * Transcode one master at the given settings through the cache. Cache hits
 * never spawn. Pass-through files come back with packedBytes === masterBytes.
 */
export async function ensurePacked(
  masterPath: string,
  settings: ExportSettings,
  options: { cacheDir: string; runner?: ToolRunner },
): Promise<PackedResult> {
  const runner = options.runner ?? spawnRunner;
  const fileName = path.basename(masterPath);
  const master = await readFile(masterPath);
  const applied = packingFor(fileName, settings);
  if (!applied) {
    return { packedPath: masterPath, packedFileName: fileName, masterBytes: master.length, packedBytes: master.length };
  }
  const packedName = packedFileName(fileName, settings);
  const key = cacheKey(master, applied.packing);
  mkdirSync(options.cacheDir, { recursive: true });
  const packedPath = path.join(options.cacheDir, `${key}-${packedName}`);
  const cached = await stat(packedPath).catch(() => null);
  if (!cached) {
    const command = transcodeCommand(fileName, settings, masterPath, packedPath);
    if (!command) {
      return { packedPath: masterPath, packedFileName: fileName, masterBytes: master.length, packedBytes: master.length };
    }
    const run = await runner(command.tool, command.args);
    if (!run.ok) {
      return { error: run.stderr.trim().split("\n").slice(-4).join("\n") || `${command.tool} failed` };
    }
  }
  const packed = await stat(packedPath);
  return { packedPath, packedFileName: packedName, masterBytes: master.length, packedBytes: packed.size };
}

export const TRANSCODE_CACHE_DIR = path.join("node_modules", ".cache", "shuttle-transcode");
```

- [ ] **Step 2: Write the tests** (pure functions plus `ensurePacked` with a fake runner writing a known file; use `mkdtemp` in the scratch tmpdir)

```ts
// src/build/transcode.test.ts
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_EXPORT_SETTINGS } from "../persistence/exportSidecar";
import {
  assetKind,
  cacheKey,
  ensurePacked,
  packedFileName,
  toolsAvailable,
  transcodeCommand,
} from "./transcode";

describe("assetKind and packedFileName", () => {
  it("derives kind from extension and passes unknown kinds through", () => {
    expect(assetKind("plate.png")).toBe("image");
    expect(assetKind("chime.wav")).toBe("audio");
    expect(assetKind("reel.mp4")).toBe("video");
    expect(assetKind("README.md")).toBe("other");
    expect(packedFileName("README.md", DEFAULT_EXPORT_SETTINGS)).toBe("README.md");
  });

  it("swaps the extension to the codec's container", () => {
    expect(packedFileName("plate.png", DEFAULT_EXPORT_SETTINGS)).toBe("plate.webp");
    expect(packedFileName("chime.wav", DEFAULT_EXPORT_SETTINGS)).toBe("chime.m4a");
    expect(packedFileName("reel.mp4", DEFAULT_EXPORT_SETTINGS)).toBe("reel.mp4");
    expect(
      packedFileName("reel.mp4", { version: 1, video: { codec: "vp9", crf: 30, maxHeight: 540 } }),
    ).toBe("reel.webm");
  });
});

describe("transcodeCommand", () => {
  it("builds cwebp for webp images and ffmpeg for the rest", () => {
    expect(transcodeCommand("p.png", DEFAULT_EXPORT_SETTINGS, "/in/p.png", "/out/p.webp")).toEqual({
      tool: "cwebp",
      args: ["-quiet", "-q", "80", "/in/p.png", "-o", "/out/p.webp"],
    });
    const audio = transcodeCommand("c.wav", DEFAULT_EXPORT_SETTINGS, "/in/c.wav", "/out/c.m4a");
    expect(audio?.tool).toBe("ffmpeg");
    expect(audio?.args).toContain("aac");
    expect(audio?.args).toContain("64k");
    const video = transcodeCommand("r.mp4", DEFAULT_EXPORT_SETTINGS, "/in/r.mp4", "/out/r.mp4");
    expect(video?.args).toContain("libx264");
    expect(video?.args).toContain("-an");
  });

  it("returns null for pass-through files", () => {
    expect(transcodeCommand("notes.md", DEFAULT_EXPORT_SETTINGS, "/a", "/b")).toBeNull();
    expect(transcodeCommand("p.png", { version: 1 }, "/a", "/b")).toBeNull();
  });
});

describe("cacheKey", () => {
  it("changes with content and with settings, and is stable otherwise", () => {
    const bytes = Buffer.from("master");
    const a = cacheKey(bytes, { codec: "webp", quality: 80 });
    expect(cacheKey(Buffer.from("master"), { codec: "webp", quality: 80 })).toBe(a);
    expect(cacheKey(Buffer.from("other"), { codec: "webp", quality: 80 })).not.toBe(a);
    expect(cacheKey(bytes, { codec: "webp", quality: 70 })).not.toBe(a);
  });
});

describe("ensurePacked", () => {
  it("spawns once, caches, and reports both weights", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "transcode-"));
    const master = path.join(dir, "plate.png");
    await writeFile(master, Buffer.alloc(1000, 7));
    let spawns = 0;
    const runner = async (_tool: string, args: string[]) => {
      spawns += 1;
      await writeFile(args[args.length - 1], Buffer.alloc(80, 1));
      return { ok: true, stderr: "" };
    };
    const first = await ensurePacked(master, DEFAULT_EXPORT_SETTINGS, { cacheDir: dir, runner });
    const second = await ensurePacked(master, DEFAULT_EXPORT_SETTINGS, { cacheDir: dir, runner });
    expect(first).toMatchObject({ masterBytes: 1000, packedBytes: 80, packedFileName: "plate.webp" });
    expect(second).toEqual(first);
    expect(spawns).toBe(1);
  });

  it("passes through unpacked kinds and surfaces tool failures", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "transcode-"));
    const master = path.join(dir, "notes.md");
    await writeFile(master, Buffer.alloc(10));
    const failing = async () => ({ ok: false, stderr: "boom\nreal reason" });
    expect(await ensurePacked(master, DEFAULT_EXPORT_SETTINGS, { cacheDir: dir, runner: failing })).toMatchObject({
      packedBytes: 10,
      masterBytes: 10,
    });
    const image = path.join(dir, "p.png");
    await writeFile(image, Buffer.alloc(10));
    expect(await ensurePacked(image, DEFAULT_EXPORT_SETTINGS, { cacheDir: dir, runner: failing })).toMatchObject({
      error: expect.stringContaining("real reason"),
    });
  });
});

describe("toolsAvailable", () => {
  it("requires both tools", async () => {
    expect(await toolsAvailable(async () => ({ ok: true, stderr: "" }))).toBe(true);
    expect(await toolsAvailable(async (tool) => ({ ok: tool === "ffmpeg", stderr: "" }))).toBe(false);
  });
});
```

- [ ] **Step 3: Gate and commit**

Run: `npm run gate` — green.

```bash
git add src/build/transcode.ts src/build/transcode.test.ts
git commit -m "feat(export): the transcode bench — pure commands, hashed cache, injectable runner"
```

---

### Task 3: Dev service plugin

**Files:**
- Create: `src/build/deckExportDevPlugin.ts`
- Create: `src/build/deckExportDevPlugin.test.ts`
- Modify: `vite.config.ts`

- [ ] **Step 1: Write the plugin.** Mirror `deckLayoutDevPlugin.ts` exactly: same JSON-only content-type gate (CORS preflight posture), same "never scaffold deck folders" rule, pure resolvers exported for tests. Endpoints:

```ts
// src/build/deckExportDevPlugin.ts
import { existsSync } from "node:fs";
import { readFile, readdir, stat, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import type { Plugin } from "vite";
import { parseExportSettings, type ExportSettings } from "../persistence/exportSidecar";
import { TRANSCODE_CACHE_DIR, assetKind, ensurePacked, toolsAvailable, type ToolRunner } from "./transcode";

export const EXPORT_SETTINGS_ENDPOINT = "/__shuttle/export-settings";
export const TRANSCODE_ENDPOINT = "/__shuttle/transcode";
export const EXPORT_RUN_ENDPOINT = "/__shuttle/export-run";

const DECK_ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

type Resolved<T> = T | { error: { status: number; reason: string } };

/** Validate a settings write; the sidecar lands beside deck.meta.json. */
export function resolveExportSettingsWrite(
  decksRoot: string,
  deckId: unknown,
  settings: unknown,
): Resolved<{ file: string; json: string; settings: ExportSettings }> {
  if (typeof deckId !== "string" || !DECK_ID_PATTERN.test(deckId)) {
    return { error: { status: 400, reason: "invalid deck id" } };
  }
  const parsed = parseExportSettings(settings);
  if (!parsed) {
    return { error: { status: 400, reason: "invalid export settings" } };
  }
  const deckDir = path.join(decksRoot, deckId);
  if (!existsSync(path.join(deckDir, "deck.meta.json"))) {
    return { error: { status: 404, reason: `unknown deck "${deckId}"` } };
  }
  return {
    file: path.join(deckDir, "deck.export.json"),
    json: `${JSON.stringify(parsed, null, 2)}\n`,
    settings: parsed,
  };
}

/** Validate a transcode request against the deck's assets folder. */
export function resolveTranscodeRequest(
  decksRoot: string,
  deckId: unknown,
  settings: unknown,
): Resolved<{ assetsDir: string; settings: ExportSettings }> {
  if (typeof deckId !== "string" || !DECK_ID_PATTERN.test(deckId)) {
    return { error: { status: 400, reason: "invalid deck id" } };
  }
  const parsed = parseExportSettings(settings);
  if (!parsed) {
    return { error: { status: 400, reason: "invalid export settings" } };
  }
  const assetsDir = path.join(decksRoot, deckId, "assets");
  if (!existsSync(path.join(decksRoot, deckId, "deck.meta.json")) || !existsSync(assetsDir)) {
    return { error: { status: 404, reason: `no assets for deck "${deckId}"` } };
  }
  return { assetsDir, settings: parsed };
}

export type TranscodeItem = {
  file: string;
  kind: string;
  masterBytes: number;
  packedBytes?: number;
  packedFileName?: string;
  error?: string;
};

/** Every transcodable asset in the folder, weighed at the given settings. */
export async function transcodeDeckAssets(
  assetsDir: string,
  settings: ExportSettings,
  options: { cacheDir: string; runner?: ToolRunner },
): Promise<TranscodeItem[]> {
  const entries = (await readdir(assetsDir)).filter((file) => assetKind(file) !== "other").sort();
  const items: TranscodeItem[] = [];
  for (const file of entries) {
    const masterPath = path.join(assetsDir, file);
    const result = await ensurePacked(masterPath, settings, options);
    if ("error" in result) {
      const masterBytes = (await stat(masterPath)).size;
      items.push({ file, kind: assetKind(file), masterBytes, error: result.error });
    } else {
      items.push({
        file,
        kind: assetKind(file),
        masterBytes: result.masterBytes,
        packedBytes: result.packedBytes,
        packedFileName: result.packedFileName,
      });
    }
  }
  return items;
}
```

The `configureServer` body wires the three endpoints with the exact request plumbing of `deckLayoutDevPlugin` (read body → parse → resolve → act). Behaviors:

- `GET ${EXPORT_SETTINGS_ENDPOINT}?deck=<id>` → `200 {enabled: true, toolsAvailable, settings}` where `settings` is the parsed sidecar or `null` (read + `parseExportSettings`; malformed reads answer `settings: null`). `toolsAvailable` is cached from one `toolsAvailable()` probe per server start.
- `POST ${EXPORT_SETTINGS_ENDPOINT}` `{deckId, settings}` → resolver → `writeFile` → `204`. No module-graph invalidation (settings are not imported by app modules).
- `POST ${TRANSCODE_ENDPOINT}` `{deckId, settings}` → resolver → `transcodeDeckAssets(assetsDir, settings, {cacheDir: path.resolve(root, TRANSCODE_CACHE_DIR)})` → `200 {toolsAvailable, items}`.
- `POST ${EXPORT_RUN_ENDPOINT}` `{deckId}` → deck-id + meta existence check as above → `spawn("node", ["scripts/export-deck.mjs", deckId], {cwd: root})`, collect stderr; on exit 0 answer `200 {artifactPath: "dist/decks/<id>/index.html", artifactBytes}` (via `stat`); nonzero answers `500` with the last 20 stderr lines.

- [ ] **Step 2: Write the tests** — resolver validation (invalid ids, invalid settings, unknown deck, traversal attempts like `"../escape"`), and `transcodeDeckAssets` against a temp assets dir with the fake runner from Task 2's test (one failing asset rides in `error` while the rest weigh). Mirror the shape of `deckLayoutDevPlugin.test.ts`.

- [ ] **Step 3: Wire vite.config.ts**

```ts
import { deckExportDevPlugin } from "./src/build/deckExportDevPlugin";
// plugins: [react(), deckLayoutDevPlugin(), deckExportDevPlugin(), ...]
// server.watch.ignored: ["**/deck.layout.json", "**/deck.export.json"]
```

- [ ] **Step 4: Gate, then live-probe the endpoints** (evidence, not assumption): start the dev server, then
`curl -s 'http://127.0.0.1:<port>/__shuttle/export-settings?deck=freight'` → settings JSON with `toolsAvailable: true`;
`curl -s -X POST -H 'content-type: application/json' -d '{"deckId":"freight","settings":{"version":1,"image":{"codec":"webp","quality":60}}}' http://127.0.0.1:<port>/__shuttle/transcode` → items with real byte counts.

- [ ] **Step 5: Commit**

```bash
git add src/build/deckExportDevPlugin.ts src/build/deckExportDevPlugin.test.ts vite.config.ts
git commit -m "feat(export): the dev service — settings writeback, cached weigh-ins, export-run"
```

---

### Task 4: Build transcode plugin

**Files:**
- Create: `src/build/deckTranscodePlugin.ts`
- Create: `src/build/deckTranscodePlugin.test.ts`
- Modify: `src/build/exportConfig.ts` (define default)
- Modify: `vite.config.ts`

- [ ] **Step 1: Default the define in `exportConfig.ts`** so dev and app builds see `null`:

In `DeckBuildOptions["define"]` add `__SHUTTLE_EXPORT_SETTINGS__: string` and in the return: `__SHUTTLE_EXPORT_SETTINGS__: "null"`. Update `exportConfig.test.ts` expectations accordingly.

- [ ] **Step 2: Write the plugin**

```ts
// src/build/deckTranscodePlugin.ts
import { readFile, readdir, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import { parseExportSettings, type ExportSettings } from "../persistence/exportSidecar";
import { TRANSCODE_CACHE_DIR, assetKind, ensurePacked, packingFor, type ToolRunner } from "./transcode";

/**
 * Deck builds only: swap each committed master for its packed twin before
 * viteSingleFile inlines it, and bake the settings plus master weights so the
 * artifact can label itself (it carries only packed bytes — master weights
 * cannot be measured there). An export at chosen settings must not silently
 * ship masters: transcode failures fail the build.
 */
export function deckTranscodePlugin(deckId: string, runner?: ToolRunner): Plugin {
  let settings: ExportSettings | null = null;
  let assetsDir = "";
  let cacheDir = "";
  return {
    name: "shuttle:deck-transcode",
    apply: "build",
    enforce: "pre",
    async config(config) {
      const root = config.root ?? process.cwd();
      assetsDir = path.resolve(root, "decks", deckId, "assets");
      cacheDir = path.resolve(root, TRANSCODE_CACHE_DIR);
      const sidecarPath = path.resolve(root, "decks", deckId, "deck.export.json");
      if (!existsSync(sidecarPath)) return;
      settings = parseExportSettings(JSON.parse(await readFile(sidecarPath, "utf8")));
      if (!settings) {
        throw new Error(`decks/${deckId}/deck.export.json is not a valid export sidecar`);
      }
      const masterBytes: Record<string, number> = {};
      if (existsSync(assetsDir)) {
        for (const file of await readdir(assetsDir)) {
          if (assetKind(file) === "other") continue;
          masterBytes[file] = (await stat(path.join(assetsDir, file))).size;
        }
      }
      config.define = {
        ...config.define,
        __SHUTTLE_EXPORT_SETTINGS__: JSON.stringify({ settings, masterBytes }),
      };
    },
    async resolveId(source, importer) {
      if (!settings || !importer || !source.startsWith(".")) return null;
      const resolved = path.resolve(path.dirname(importer), source);
      if (!resolved.startsWith(assetsDir + path.sep)) return null;
      if (!packingFor(path.basename(resolved), settings)) return null;
      const packed = await ensurePacked(resolved, settings, { cacheDir, runner });
      if ("error" in packed) {
        throw new Error(`transcode failed for ${path.basename(resolved)}: ${packed.error}`);
      }
      return packed.packedPath;
    },
  };
}
```

- [ ] **Step 3: Write the tests** — with a temp root and the fake runner: `config` bakes `{settings, masterBytes}` into `config.define` and throws on a malformed sidecar; `resolveId` redirects `../assets/plate.png` (importer inside the deck) to a cache path ending in `.webp`, returns null for non-asset imports and pass-through files, and throws when the runner fails.

- [ ] **Step 4: Wire vite.config.ts**

```ts
import { deckTranscodePlugin } from "./src/build/deckTranscodePlugin";
// ...(isDeckBuild && deckId ? [deckScopePlugin(deckId), deckTranscodePlugin(deckId), viteSingleFile()] : []),
```

- [ ] **Step 5: Gate and commit**

```bash
git add src/build/deckTranscodePlugin.ts src/build/deckTranscodePlugin.test.ts src/build/exportConfig.ts src/build/exportConfig.test.ts vite.config.ts
git commit -m "feat(export): the build packs the crates — masters swap for packed bytes, settings bake into the artifact"
```

---

### Task 5: App export client

**Files:**
- Create: `src/persistence/exportClient.ts`
- Create: `src/persistence/exportClient.test.ts`

- [ ] **Step 1: Write the client**, mirroring `deckWriteBack.ts`'s guarded-fetch posture (absent server → feature reports unavailable, never throws):

```ts
// src/persistence/exportClient.ts
import type { ExportSettings } from "./exportSidecar";
import type { TranscodeItem } from "../build/deckExportDevPlugin";

export type ExportServiceStatus = {
  available: boolean;
  toolsAvailable: boolean;
  settings: ExportSettings | null;
};

export async function fetchExportStatus(deckId: string): Promise<ExportServiceStatus> {
  try {
    const response = await fetch(`/__shuttle/export-settings?deck=${encodeURIComponent(deckId)}`);
    if (!response.ok) return { available: false, toolsAvailable: false, settings: null };
    const body: unknown = await response.json();
    const record = body as { enabled?: unknown; toolsAvailable?: unknown; settings?: unknown };
    return {
      available: record.enabled === true,
      toolsAvailable: record.toolsAvailable === true,
      settings: (record.settings ?? null) as ExportSettings | null,
    };
  } catch {
    return { available: false, toolsAvailable: false, settings: null };
  }
}

export async function saveExportSettings(deckId: string, settings: ExportSettings): Promise<boolean> {
  try {
    const response = await fetch("/__shuttle/export-settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deckId, settings }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export type TranscodeReport = { toolsAvailable: boolean; items: TranscodeItem[] };

export async function requestTranscode(deckId: string, settings: ExportSettings): Promise<TranscodeReport | null> {
  try {
    const response = await fetch("/__shuttle/transcode", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deckId, settings }),
    });
    if (!response.ok) return null;
    return (await response.json()) as TranscodeReport;
  } catch {
    return null;
  }
}

export type ExportRunResult = { artifactPath: string; artifactBytes: number } | { error: string };

export async function runExport(deckId: string): Promise<ExportRunResult> {
  try {
    const response = await fetch("/__shuttle/export-run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deckId }),
    });
    if (!response.ok) return { error: await response.text() };
    return (await response.json()) as { artifactPath: string; artifactBytes: number };
  } catch (error) {
    return { error: String(error) };
  }
}
```

- [ ] **Step 2: Tests** with a mocked `fetch` (pattern: `deckWriteBack.test.ts`): ok paths, non-ok → unavailable/null/error, thrown fetch → same.

- [ ] **Step 3: Gate and commit**

```bash
git add src/persistence/exportClient.ts src/persistence/exportClient.test.ts
git commit -m "feat(export): the app-side client — guarded fetches, absent server means absent feature"
```

---

### Task 6: Palette command and export panel

**Files:**
- Create: `src/app/ExportPanel.tsx`
- Create: `src/app/ExportPanel.test.tsx`
- Modify: `src/app/commands.ts` (+ its test)
- Modify: `src/App.tsx`
- Modify: `src/App.test.tsx`

Read `src/app/SearchPalette.tsx`, `src/app/CommandPalette.tsx`, and their App.tsx wiring first; the panel is the third member of the palette family and must follow the one-surface-open-at-a-time rule those two establish.

- [ ] **Step 1: Add the command** to `commands.ts`: id `"deck.export"`, label `"Export deck…"`, no shortcut. Extend `CommandId` union; add a `commands.test.ts` expectation alongside the existing catalog assertions.

- [ ] **Step 2: Write `ExportPanel.tsx`.** A dialog (`role="dialog"`, `aria-label="Export deck"`) in the palette family's chrome idiom, props `{ deckId: string; onDismiss: () => void }`. On mount: `fetchExportStatus(deckId)`; settings default to `DEFAULT_EXPORT_SETTINGS` merged under any sidecar values. Controls: per-kind codec `<select>` + numeric input (image quality 1–100, audio bitrate 32–320, video crf 0–51 and maxHeight); every change writes through `saveExportSettings` and schedules `requestTranscode` debounced 400 ms. Rows render `file · masterBytes → packedBytes` with the freight `formatBytes` convention (the panel carries its own tiny formatter — do not import deck modules into the app). Footer: gross master/packed totals, packed × 4/3 as "inlined weight", and an Export button → `runExport`, rendering `artifactPath · bytes` or the error tail. `toolsAvailable: false` disables transcode/export and shows "bench tools unavailable (ffmpeg, cwebp)". All interactive elements stop pointerdown propagation (canvas gesture fencing, same as the sibling palettes).

- [ ] **Step 3: Wire App.tsx.** Palette command dispatch opens the panel for the active deck; the command only appears/executes when `fetchExportStatus(activeDeckId).available` (probe once alongside the existing `initWriteBack` boot path and store in app state). Dismiss follows the palette family (Esc, outside click) — mirror SearchPalette's wiring.

- [ ] **Step 4: Tests.** `ExportPanel.test.tsx` with mocked `exportClient` module: renders rows from a canned transcode report; disables on `toolsAvailable: false`; debounced save+transcode fires on a quality change (fake timers); export button renders the result. In `App.test.tsx`: with the export status mocked unavailable (default), the command palette does **not** list "Export deck…" (add to the existing command-palette test); with it mocked available, it does.

- [ ] **Step 5: Gate and commit**

```bash
git add src/app/ExportPanel.tsx src/app/ExportPanel.test.tsx src/app/commands.ts src/app/commands.test.ts src/App.tsx src/App.test.tsx
git commit -m "feat(export): the palette learns to pack — an export panel with live weights"
```

---

### Task 7: Freight masters

**Files:**
- Modify: `scripts/generate-freight-assets.mjs`
- Modify: `decks/freight/assets/` (regenerate; delete packed/exhibit files)
- Modify: `decks/freight/assets/README.md`

- [ ] **Step 1: Rework the generator** to write masters directly into `decks/freight/assets/` (default outDir `decks/freight/assets` resolved from the script location; keep the optional argv override). Raise quality: `WIDTH = 1280`, `HEIGHT = 800`; chime `sampleRate = 44100`, `seconds = 2.8`. Update the header comment: masters are the committed authored truth; packing happens at export (spec §Freight retool).

- [ ] **Step 2: Regenerate and swap the cargo**

```bash
node scripts/generate-freight-assets.mjs
git rm decks/freight/assets/plate-*.webp decks/freight/assets/chime.m4a \
       decks/freight/assets/scale-motion.gif decks/freight/assets/scale-motion.mp4 \
       decks/freight/assets/scale-plate.png decks/freight/assets/scale-plate.webp \
       decks/freight/assets/scale-tone.m4a decks/freight/assets/scale-tone.wav
# reel master, bench-generated once (ffmpeg present on the bench):
ffmpeg -f lavfi -i "mandelbrot=size=960x540:rate=24" -t 5 \
  -vf "hue=s=0,curves=r='0/0.05 0.5/0.32 1/0.94':g='0/0.07 0.5/0.40 1/0.96':b='0/0.13 0.5/0.56 1/0.99'" \
  -c:v libx264 -crf 18 -preset slow -pix_fmt yuv420p decks/freight/assets/reel.mp4
ls -la decks/freight/assets/   # expect: chime.wav, plate-*.png ×3, reel.mp4, README.md — total ≈ 4–5 MB
```

- [ ] **Step 3: Rewrite the provenance README**: masters are committed and regenerable (generator for plates/chime, the ffmpeg line above for the reel); no packed files live here — packing happens at export per `deck.export.json`. Delete the scale-pair section.

- [ ] **Step 4: Commit** (the deck now fails to import `.webp`/`.m4a` — Task 8 lands the slide changes; commit both together if the gate must stay green per commit: fold this step's `git add` into Task 8's commit)

---

### Task 8: Freight retool — four stops, one cargo set

**Files:**
- Modify: `decks/freight/slides/cargo.ts`
- Create: `decks/freight/slides/bom.ts`, `decks/freight/slides/bom.test.ts`
- Create: `decks/freight/slides/exportService.ts`, `decks/freight/slides/exportService.test.ts`
- Rewrite: `decks/freight/slides/DoctrineSlide.tsx`
- Modify: `decks/freight/slides/PlatesSlide.tsx`, `ChimeSlide.tsx`, `ReelSlide.tsx`
- Delete: `decks/freight/slides/ScaleSlide.tsx`
- Modify: `decks/freight/slides/freight.css`, `decks/freight/index.ts`, `decks/freight/deck.meta.json`
- Modify: `src/decks/freight.test.ts`, `src/App.test.tsx`

- [ ] **Step 1: cargo.ts carries masters only**

```ts
import chimeUrl from "../assets/chime.wav";
import dunesUrl from "../assets/plate-dunes.png";
import orbUrl from "../assets/plate-orb.png";
import ridgelineUrl from "../assets/plate-ridgeline.png";
import reelUrl from "../assets/reel.mp4";
```

`CargoItem` keeps `{id, file, spec, url}`; `PLATES` (spec `"PNG master · 1280×800"`), `CHIME` (spec `"WAV master · 44,100 Hz · mono"`), `REEL` (spec `"H.264 master · 960×540 · CRF 18"`), `CARGO = [...PLATES, CHIME, REEL]`. `SCALE_PAIRS`/`SCALE_CARGO` are deleted. Note in the hold comment: in dev these URLs serve masters; in an exported artifact they are the packed bytes (the build swapped them), so measuring `fetch(url)` weighs *what shipped* in both worlds.

- [ ] **Step 2: `bom.ts` — pure BOM math** (+ tests): `bomRows(cargo, transcodeItems | bakedMasterBytes, weights)` producing per-crate `{file, masterBytes?, packedBytes?, ratio}` and `bomTotals(rows)` → `{master, packed, inlined}` with `inlined = Math.ceil(packed * 4 / 3)`; `formatRatio` moves here from `format.ts` unchanged. Tests: totals, surcharge rounding, missing weights leave holes not NaNs.

- [ ] **Step 3: `exportService.ts` — the slide-side client.** Same four functions as `src/persistence/exportClient.ts` but self-contained in the deck (the deck's contracts are the endpoints and the baked define, not app modules — spec §Freight widget). Also `bakedExport()`:

```ts
export function bakedExport():
  | { settings: import("../../../src/persistence/exportSidecar").ExportSettings; masterBytes: Record<string, number> }
  | null {
  return typeof __SHUTTLE_EXPORT_SETTINGS__ === "undefined" ? null : __SHUTTLE_EXPORT_SETTINGS__;
}
```

Tests: `bakedExport` guard behavior with the global stubbed and absent; fetch wrappers against a mocked `fetch`.

- [ ] **Step 4: Rewrite `DoctrineSlide.tsx` — "Compress before you crate", the bill of materials.** Two modes:
  - **Artifact mode** (`bakedExport()` non-null): a settings line per kind (e.g. `image — WebP q80 · audio — AAC 64 kbps · video — H.264 CRF 26 ≤540p`), BOM rows from baked `masterBytes` vs `useCargoWeights(CARGO)` measured packed bytes, per-row ratio, totals with the ×4/3 line. Stamp text: "Packed at export".
  - **Dev mode**: `fetchExportStatus("freight")`; when available, render the widget — the same per-kind controls as the app panel (pointer-fenced via `stopFreightGesture` on every control), writing through `saveExportSettings` and refreshing rows via `requestTranscode` (debounced 400 ms); BOM rows show `masterBytes → packedBytes` from the report. `toolsAvailable: false` → packed column reads "bench unavailable". Export button → `runExport` → `artifact · <bytes>` line or error tail. When the service is entirely absent (exported-artifact-served-over-http edge, tests): fall back to measuring masters via `useCargoWeights` and showing settings from the sidecar-less default with the note "export service offline".
  - Copy is plainspoken (spec §Slide copy tone): eyebrow `Freight · 01 / packing list`, headline `Compress before you crate`, note: `Packing runs at export with these settings. The build inlines packed bytes as data: URIs at 4/3 weight; the authoring tool always shows masters.`
  - jsdom safety: all fetches behind `typeof fetch === "function"`, no rAF, no media.

- [ ] **Step 5: Retool the three cargo slides.** Each keeps its current mechanism, swaps to master cargo, and gains a master→packed readout line fed by (dev) a shared `requestTranscode` result or (artifact) baked masters + measured weights — extract that lookup into a small hook `usePackedReadout(cargo)` in `slides/usePackedReadout.ts` reused by all three (returns `{masterBytes?, packedBytes?}` per id). Copy rewrites, factual register:
  - Plates — eyebrow `Freight · 02 / image cargo`, headline `Three plates, packed on export`, caption per plate `PNG master · 1280×800 · <master> → <packed>`, note `The gallery shows the committed masters. Export packs them to the image settings; both weights are measured from bytes.`
  - Chime — eyebrow `Freight · 03 / audio cargo`, headline `One chime, decoded from shipped bytes`, readout `chime.wav · <master> → <packed> · <samples> samples · <rate> Hz`, note `The waveform is plotted from samples decoded out of the shipped bytes.`
  - Reel — eyebrow `Freight · 04 / video cargo`, headline `One reel, played from shipped bytes`, readout keeps file/spec/weight plus `→ <packed>`; the wire line stays (it is factual). Note: `The reel is imported like a module and weighed at runtime. In the exported artifact the wire reads data:.`
  - Delete `ScaleSlide.tsx`; remove scale CSS blocks (`.freight-scale-rows` through `.freight-pair-title`) and add widget/BOM styles under a `/* --- 01 · packing list --- */` section reusing the doctrine-table idiom for rows and `.freight-button` for controls.

- [ ] **Step 6: Route, meta, and corpus.** `index.ts` definitions in order `freight-doctrine`, `freight-plates`, `freight-chime`, `freight-reel` with factual searchText (e.g. doctrine: `"packing list bill of materials export settings codec quality WebP AAC H.264 base64 four thirds master packed weights export button"`). `deck.meta.json` description: `"The packaging deck: committed masters, packing at export per deck.export.json, every weight measured from shipped bytes."` `freight.test.ts`: EXPECTED_IDS to the four-stop route (test name: "ships a four-stop route…"). `App.test.tsx`: `"29 results"` → `"28 results"`.

- [ ] **Step 7: Gate and commit** (include Task 7's asset changes)

Run: `npm run gate` — green.

```bash
git add -A
git commit -m "feat(freight)!: masters become the cargo — the packing list leads, the scale retires into every slide"
```

---

### Task 9: Docs — the doctrine rewrite

**Files:**
- Modify: `decks/README.md`

- [ ] **Step 1: Rewrite the packing bullet** (replacing the "Packaging never compresses" bullet wholesale):

```markdown
- Masters are the authored truth: decks commit high-quality cargo (PNG, WAV, a clean
  H.264 master) and the authoring tool always shows it. Packing happens at export,
  governed by the committed `deck.export.json` sidecar (per-kind codec and quality —
  see docs/specs/2026-07-18-export-packing-spec.md); the build swaps masters for
  packed bytes before inlining and never transcodes outside a deck export. Absent
  sidecar means the committed bytes ship unchanged. Base64 inlining still ships every
  packed byte at 4/3 weight — budget against packed size × 1.33. Keep committed
  masters within a few MB per deck. The `freight` deck demonstrates the pipeline.
```

Also update the freight entry in the deck list to: `` `freight` (the packaging deck: committed masters, export-time packing, weights measured live) `` and the provenance line to point at the generator + reel command in freight's assets README.

- [ ] **Step 2: Gate and commit**

```bash
git add decks/README.md
git commit -m "docs(decks): the doctrine reverses — masters in the hold, packing at the dock"
```

---

### Task 10: Live evidence loop

No new files; this is the taxonomy's evidence loop and must pass before the branch is done.

- [ ] **Step 1: Dev drive.** Start the bridged dev server (`dev-freight-reconcile` in `.claude/launch.json`). On `?deck=freight&slide=freight-doctrine&view=presentation`: BOM rows show master → packed weights; change image quality 80 → 40 in the widget; packed weight drops within ~2 s (first transcode) and instantly on revert (cache). Confirm `decks/freight/deck.export.json` on disk reflects the change, then restore it (`git checkout -- decks/freight/deck.export.json` if needed).
- [ ] **Step 2: Panel drive.** Open the command palette → "Export deck…" → same rows; Export button produces `dist/decks/freight/index.html` and reports its size.
- [ ] **Step 3: Artifact drive.** Serve `dist` (bridged `dist-freight-reconcile` entry), open the artifact: doctrine slide shows the baked settings and master→packed rows (masters from the bake, packed measured); plates/chime/reel play from `data:` URIs with zero HTTP resource requests; packed image is visibly the WebP (check a plate's data: prefix `data:image/webp`).
- [ ] **Step 4: Gate once more** (`npm run gate`), then commit anything the drive shook loose.

---

## Self-review notes (resolved inline)

- Spec coverage: settings contract (T1), dev service (T3), build plugin + bake incl. master weights (T4), app surface (T6), freight retool + copy tone (T7/T8), doctrine docs (T9), errors (T2–T6 behaviors), testing + evidence loop (per task + T10). Slide-count corpus move rides T8.
- Type consistency: `ExportSettings`/`TranscodeItem`/`ToolRunner` defined once (T1/T3/T2) and imported everywhere else; `ensurePacked` returns `packedFileName` used by T3's items.
- The old `format.ts` `formatRatio` moves to `bom.ts` (T8); `wireScheme` stays in `format.ts` for the reel.
