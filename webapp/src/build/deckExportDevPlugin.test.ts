// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { mkdtemp, writeFile } from "node:fs/promises";
import os, { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_EXPORT_SETTINGS } from "../persistence/exportSidecar";
import { createInFlightGuard } from "./devEndpointKit";
import {
  resolveExportRun,
  resolveExportSettingsWrite,
  resolveTranscodeRequest,
  transcodeDeckAssets,
} from "./deckExportDevPlugin";

let decksRoot: string;

beforeAll(() => {
  decksRoot = mkdtempSync(path.join(os.tmpdir(), "shuttle-decks-"));
  mkdirSync(path.join(decksRoot, "fixture"), { recursive: true });
  writeFileSync(
    path.join(decksRoot, "fixture", "deck.meta.json"),
    JSON.stringify({ id: "fixture", title: "Fixture", description: "", tags: [] }),
  );
});

afterAll(() => {
  rmSync(decksRoot, { recursive: true, force: true });
});

describe("resolveExportSettingsWrite", () => {
  it("rejects a traversal id", () => {
    const result = resolveExportSettingsWrite(decksRoot, "../escape", DEFAULT_EXPORT_SETTINGS);

    expect(result).toEqual({ error: { status: 400, reason: "invalid deck id" } });
    expect("file" in result).toBe(false);
  });

  it("rejects an uppercase id", () => {
    const result = resolveExportSettingsWrite(decksRoot, "UPPER", DEFAULT_EXPORT_SETTINGS);

    expect(result).toEqual({ error: { status: 400, reason: "invalid deck id" } });
  });

  it("rejects a non-string deckId", () => {
    const result = resolveExportSettingsWrite(decksRoot, 42, DEFAULT_EXPORT_SETTINGS);

    expect(result).toEqual({ error: { status: 400, reason: "invalid deck id" } });
  });

  it("rejects invalid export settings", () => {
    const result = resolveExportSettingsWrite(decksRoot, "fixture", { version: 2 });

    expect(result).toEqual({ error: { status: 400, reason: "invalid export settings" } });
  });

  it("answers 404 for a well-formed id whose folder has no deck.meta.json", () => {
    const result = resolveExportSettingsWrite(decksRoot, "ghost", DEFAULT_EXPORT_SETTINGS);

    expect(result).toEqual({ error: { status: 404, reason: 'unknown deck "ghost"' } });
  });

  it("resolves a valid write to <root>/fixture/deck.export.json with pretty JSON + trailing newline", () => {
    const result = resolveExportSettingsWrite(decksRoot, "fixture", DEFAULT_EXPORT_SETTINGS);

    expect("error" in result).toBe(false);
    if ("error" in result) throw new Error("unreachable");

    expect(result.json).toBe(`${JSON.stringify(DEFAULT_EXPORT_SETTINGS, null, 2)}\n`);
    expect(result.file.endsWith(`fixture${path.sep}deck.export.json`)).toBe(true);
    expect(result.settings).toEqual(DEFAULT_EXPORT_SETTINGS);
  });

  it("round-trips the resolved output through the filesystem", async () => {
    const result = resolveExportSettingsWrite(decksRoot, "fixture", DEFAULT_EXPORT_SETTINGS);

    if ("error" in result) throw new Error("unreachable");

    await writeFile(result.file, result.json, "utf8");
    const roundTripped = JSON.parse(readFileSync(result.file, "utf8"));

    expect(roundTripped).toEqual(DEFAULT_EXPORT_SETTINGS);
  });
});

describe("resolveTranscodeRequest", () => {
  it("rejects a bad deck id", () => {
    const result = resolveTranscodeRequest(decksRoot, "Bad!", DEFAULT_EXPORT_SETTINGS);

    expect(result).toEqual({ error: { status: 400, reason: "invalid deck id" } });
  });

  it("rejects invalid export settings", () => {
    const result = resolveTranscodeRequest(decksRoot, "fixture", { version: 2 });

    expect(result).toEqual({ error: { status: 400, reason: "invalid export settings" } });
  });

  it("answers 404 when the deck has no assets dir", () => {
    const result = resolveTranscodeRequest(decksRoot, "fixture", DEFAULT_EXPORT_SETTINGS);

    expect(result).toEqual({ error: { status: 404, reason: 'no assets for deck "fixture"' } });
  });

  it("answers 404 for an unknown deck", () => {
    const result = resolveTranscodeRequest(decksRoot, "ghost", DEFAULT_EXPORT_SETTINGS);

    expect(result).toEqual({ error: { status: 404, reason: 'no assets for deck "ghost"' } });
  });

  it("resolves the assets dir and settings when the deck has assets", () => {
    mkdirSync(path.join(decksRoot, "fixture", "assets"), { recursive: true });

    const result = resolveTranscodeRequest(decksRoot, "fixture", DEFAULT_EXPORT_SETTINGS);

    expect("error" in result).toBe(false);
    if ("error" in result) throw new Error("unreachable");

    expect(result.assetsDir.endsWith(`fixture${path.sep}assets`)).toBe(true);
    expect(result.settings).toEqual(DEFAULT_EXPORT_SETTINGS);
  });
});

describe("resolveExportRun", () => {
  it("rejects a bad deck id", () => {
    const guard = createInFlightGuard<string>();
    const result = resolveExportRun(decksRoot, guard, "Bad!");

    expect(result).toEqual({ error: { status: 400, reason: "invalid deck id" } });
  });

  it("answers 404 for an unknown deck", () => {
    const guard = createInFlightGuard<string>();
    const result = resolveExportRun(decksRoot, guard, "ghost");

    expect(result).toEqual({ error: { status: 404, reason: 'unknown deck "ghost"' } });
  });

  it("claims the in-flight slot on success", () => {
    const guard = createInFlightGuard<string>();
    const result = resolveExportRun(decksRoot, guard, "fixture");

    expect(result).toEqual({ deckId: "fixture" });
    expect(guard.isRunning("fixture")).toBe(true);
  });

  it("answers 409 for a deck already running, without disturbing another deck's slot", () => {
    mkdirSync(path.join(decksRoot, "fixture-2"), { recursive: true });
    writeFileSync(
      path.join(decksRoot, "fixture-2", "deck.meta.json"),
      JSON.stringify({ id: "fixture-2", title: "Fixture 2", description: "", tags: [] }),
    );

    const guard = createInFlightGuard<string>();
    expect(resolveExportRun(decksRoot, guard, "fixture")).toEqual({ deckId: "fixture" });

    const second = resolveExportRun(decksRoot, guard, "fixture");
    expect(second).toEqual({
      error: { status: 409, reason: 'export already running for deck "fixture"' },
    });

    // A different deck is unaffected by the first deck's in-flight slot.
    expect(resolveExportRun(decksRoot, guard, "fixture-2")).toEqual({ deckId: "fixture-2" });

    guard.finish("fixture");
    expect(resolveExportRun(decksRoot, guard, "fixture")).toEqual({ deckId: "fixture" });
  });
});

describe("transcodeDeckAssets", () => {
  it("packs recognized assets, skips others, and reports both weights", async () => {
    const assetsDir = await mkdtemp(path.join(tmpdir(), "export-assets-"));
    const cacheDir = await mkdtemp(path.join(tmpdir(), "export-cache-"));
    await writeFile(path.join(assetsDir, "plate.png"), Buffer.alloc(1000, 7));
    await writeFile(path.join(assetsDir, "notes.md"), "just some notes");

    const runner = async (_tool: string, args: string[]) => {
      await writeFile(args[args.length - 1], Buffer.alloc(80, 1));
      return { ok: true, stderr: "" };
    };

    const items = await transcodeDeckAssets(assetsDir, DEFAULT_EXPORT_SETTINGS, { cacheDir, runner });

    expect(items).toEqual([
      {
        file: "plate.png",
        kind: "image",
        masterBytes: 1000,
        packedBytes: 80,
        packedFileName: "plate.webp",
      },
    ]);
  });

  it("carries an error and the master weight when the runner fails, without failing the batch", async () => {
    const assetsDir = await mkdtemp(path.join(tmpdir(), "export-assets-"));
    const cacheDir = await mkdtemp(path.join(tmpdir(), "export-cache-"));
    await writeFile(path.join(assetsDir, "plate.png"), Buffer.alloc(1000, 7));

    const failing = async () => ({ ok: false, stderr: "boom\nreal reason" });

    const items = await transcodeDeckAssets(assetsDir, DEFAULT_EXPORT_SETTINGS, {
      cacheDir,
      runner: failing,
    });

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ file: "plate.png", kind: "image", masterBytes: 1000 });
    expect(items[0].error).toContain("real reason");
    expect(items[0].packedBytes).toBeUndefined();
  });
});
