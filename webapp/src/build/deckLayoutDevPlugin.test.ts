// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { refreshSidecarModules, resolveDeckLayoutWrite } from "./deckLayoutDevPlugin";

let decksRoot: string;

beforeAll(() => {
  decksRoot = mkdtempSync(path.join(os.tmpdir(), "shuttle-decks-"));
  mkdirSync(path.join(decksRoot, "demo"), { recursive: true });
  writeFileSync(
    path.join(decksRoot, "demo", "deck.meta.json"),
    JSON.stringify({ id: "demo", title: "Demo", description: "", tags: [] }),
  );
});

afterAll(() => {
  rmSync(decksRoot, { recursive: true, force: true });
});

const validLayout = { version: 1, slideRoute: ["intro", "outro"] };

describe("resolveDeckLayoutWrite", () => {
  it("rejects a traversal id", () => {
    const result = resolveDeckLayoutWrite(decksRoot, "../evil", validLayout);

    expect(result).toEqual({ error: { status: 400, reason: "invalid deck id" } });
    expect("file" in result).toBe(false);
  });

  it("rejects an uppercase/invalid id", () => {
    const result = resolveDeckLayoutWrite(decksRoot, "Demo!", validLayout);

    expect(result).toEqual({ error: { status: 400, reason: "invalid deck id" } });
  });

  it("rejects a non-string deckId", () => {
    const result = resolveDeckLayoutWrite(decksRoot, 42, validLayout);

    expect(result).toEqual({ error: { status: 400, reason: "invalid deck id" } });
  });

  it("rejects a layout with wrong version", () => {
    const result = resolveDeckLayoutWrite(decksRoot, "demo", { version: 2, slideRoute: [] });

    expect(result).toEqual({ error: { status: 400, reason: "invalid layout shape" } });
  });

  it("rejects a layout with non-string route entries", () => {
    const result = resolveDeckLayoutWrite(decksRoot, "demo", { version: 1, slideRoute: [1] });

    expect(result).toEqual({ error: { status: 400, reason: "invalid layout shape" } });
  });

  it("answers 404 for a well-formed id whose folder has no deck.meta.json", () => {
    const result = resolveDeckLayoutWrite(decksRoot, "ghost", validLayout);

    expect(result).toEqual({ error: { status: 404, reason: 'unknown deck "ghost"' } });
  });

  it("resolves a valid write to <root>/demo/deck.layout.json with pretty JSON + trailing newline", () => {
    const result = resolveDeckLayoutWrite(decksRoot, "demo", validLayout);

    expect("error" in result).toBe(false);
    if ("error" in result) throw new Error("unreachable");

    expect(result.json).toBe(`${JSON.stringify(validLayout, null, 2)}\n`);
    expect(result.file.endsWith(`demo${path.sep}deck.layout.json`)).toBe(true);
  });

  it("round-trips the resolved output through the filesystem", async () => {
    const result = resolveDeckLayoutWrite(decksRoot, "demo", validLayout);

    if ("error" in result) throw new Error("unreachable");

    await writeFile(result.file, result.json, "utf8");
    const roundTripped = JSON.parse(readFileSync(result.file, "utf8"));

    expect(roundTripped).toEqual(validLayout);
  });
});

describe("refreshSidecarModules", () => {
  it("invalidates the whole module graph so the next load composes one registry", () => {
    // Partial invalidation is not enough: Vite keys module instances by URL
    // including its ?t= cache-buster, so re-stamping only part of the import
    // graph lets a single page load evaluate both a fresh and a stale
    // registry singleton.
    const invalidateAll = vi.fn();

    refreshSidecarModules({ moduleGraph: { invalidateAll } });

    expect(invalidateAll).toHaveBeenCalledTimes(1);
  });
});
