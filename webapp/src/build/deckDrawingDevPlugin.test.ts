// src/build/deckDrawingDevPlugin.test.ts
// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveDeckDrawingWrite } from "./deckDrawingDevPlugin";

let decksRoot: string;

beforeAll(() => {
  decksRoot = mkdtempSync(path.join(os.tmpdir(), "shuttle-decks-"));
  mkdirSync(path.join(decksRoot, "demo"), { recursive: true });
  writeFileSync(
    path.join(decksRoot, "demo", "deck.meta.json"),
    JSON.stringify({ id: "demo", title: "Demo" }),
  );
});

afterAll(() => {
  rmSync(decksRoot, { recursive: true, force: true });
});

const validDrawing = {
  version: 1,
  scene: { type: "excalidraw", version: 2, elements: [{ id: "a" }] },
  bindings: { a: { slideIds: ["s1"] } },
};
const validSvg = '<svg xmlns="http://www.w3.org/2000/svg"><g data-element-id="a"></g></svg>';

describe("resolveDeckDrawingWrite", () => {
  it("rejects a traversal id", () => {
    const result = resolveDeckDrawingWrite(decksRoot, "../evil", validDrawing, validSvg);
    expect(result).toEqual({ error: { status: 400, reason: "invalid deck id" } });
  });

  it("rejects an invalid drawing with the validator's reason", () => {
    const result = resolveDeckDrawingWrite(decksRoot, "demo", { version: 9 }, validSvg);
    expect(result).toEqual({ error: { status: 400, reason: "unsupported version" } });
  });

  it("rejects a non-svg payload", () => {
    const result = resolveDeckDrawingWrite(decksRoot, "demo", validDrawing, "<html>");
    expect(result).toEqual({ error: { status: 400, reason: "svg must be <svg> markup" } });
  });

  it("answers 404 for an unknown deck", () => {
    const result = resolveDeckDrawingWrite(decksRoot, "ghost", validDrawing, validSvg);
    expect(result).toEqual({ error: { status: 404, reason: 'unknown deck "ghost"' } });
  });

  it("resolves both sidecar writes with pretty JSON + trailing newlines", () => {
    const result = resolveDeckDrawingWrite(decksRoot, "demo", validDrawing, validSvg);

    if ("error" in result) throw new Error("unreachable");
    expect(result.writes).toHaveLength(2);
    const [json, svg] = result.writes;
    expect(json.file.endsWith(`demo${path.sep}deck.drawing.json`)).toBe(true);
    expect(json.contents).toBe(`${JSON.stringify(validDrawing, null, 2)}\n`);
    expect(svg.file.endsWith(`demo${path.sep}deck.drawing.svg`)).toBe(true);
    expect(svg.contents).toBe(`${validSvg}\n`);
  });

  it("reads back an existing drawing sidecar", async () => {
    const result = resolveDeckDrawingWrite(decksRoot, "demo", validDrawing, validSvg);
    if ("error" in result) throw new Error("unreachable");
    for (const write of result.writes) writeFileSync(write.file, write.contents, "utf8");

    expect(JSON.parse(readFileSync(result.writes[0].file, "utf8"))).toEqual(validDrawing);
  });
});
