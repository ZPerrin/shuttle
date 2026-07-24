// @vitest-environment node
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { IDS_ANCHOR, IMPORT_ANCHOR, SLIDES_ANCHOR } from "./anchors";
import { executeScaffold, resolveScaffoldRequest } from "./scaffoldFs";

let decksRoot: string;

beforeEach(() => {
  decksRoot = mkdtempSync(path.join(tmpdir(), "shuttle-scaffold-"));
});

afterEach(() => {
  rmSync(decksRoot, { recursive: true, force: true });
});

function seedDeck(id: string, options?: { anchored?: boolean; drawing?: boolean }) {
  const dir = path.join(decksRoot, id);
  mkdirSync(path.join(dir, "slides"), { recursive: true });
  writeFileSync(path.join(dir, "deck.meta.json"), JSON.stringify({ id, title: id }));
  writeFileSync(
    path.join(dir, "index.ts"),
    options?.anchored === false
      ? "export default {};\n"
      : `${IMPORT_ANCHOR}\nconst definitions = [\n  ${SLIDES_ANCHOR}\n];\n`,
  );
  writeFileSync(
    path.join(dir, "deck.shape.test.ts"),
    `const EXPECTED_IDS = [\n  ${IDS_ANCHOR}\n];\n`,
  );
  if (options?.drawing) {
    writeFileSync(path.join(dir, "deck.drawing.json"), "{}");
  }
}

describe("resolveScaffoldRequest", () => {
  it("rejects malformed bodies", () => {
    expect(resolveScaffoldRequest(decksRoot, null)).toHaveProperty("error");
    expect(resolveScaffoldRequest(decksRoot, { kind: "deck" })).toHaveProperty("error");
    expect(
      resolveScaffoldRequest(decksRoot, { kind: "deck", name: "x", template: "nope" }),
    ).toHaveProperty("error");
  });

  it("rejects a deck that already exists", () => {
    seedDeck("taken");
    const result = resolveScaffoldRequest(decksRoot, {
      kind: "deck",
      name: "Taken",
      template: "blank",
    });
    expect(result).toEqual({ error: { status: 409, reason: 'deck "taken" already exists' } });
  });

  it("rejects a slide into an unknown deck", () => {
    const result = resolveScaffoldRequest(decksRoot, {
      kind: "slide",
      deckId: "ghost",
      name: "Intro",
      template: "blank",
    });
    expect(result).toEqual({ error: { status: 404, reason: 'unknown deck "ghost"' } });
  });

  it("rejects a slide into an unanchored deck with 409", () => {
    seedDeck("bespoke", { anchored: false });
    const result = resolveScaffoldRequest(decksRoot, {
      kind: "slide",
      deckId: "bespoke",
      name: "Extra",
      template: "blank",
    });
    expect(result).toEqual({
      error: { status: 409, reason: "deck does not accept scaffolded slides (no anchors)" },
    });
  });

  it("rejects a diagram slide when a drawing exists", () => {
    seedDeck("mapped", { drawing: true });
    const result = resolveScaffoldRequest(decksRoot, {
      kind: "slide",
      deckId: "mapped",
      name: "Map",
      template: "diagram",
    });
    expect(result).toEqual({ error: { status: 409, reason: "deck already has a drawing" } });
  });

  it("resolves a valid slide request to absolute writes", () => {
    seedDeck("host");
    const result = resolveScaffoldRequest(decksRoot, {
      kind: "slide",
      deckId: "host",
      name: "Second Take",
      template: "blank",
      brief: "angle two",
    });
    if ("error" in result) throw new Error(JSON.stringify(result.error));
    expect(result.slideId).toBe("host-second-take");
    expect(result.writes.every((w) => w.file.startsWith(path.join(decksRoot, "host")))).toBe(true);
  });
});

describe("executeScaffold", () => {
  it("creates a new deck folder and writes every planned file", async () => {
    const result = resolveScaffoldRequest(decksRoot, {
      kind: "deck",
      name: "Field Notes",
      template: "blank",
      brief: "notes",
    });
    if ("error" in result) throw new Error(JSON.stringify(result.error));

    await executeScaffold(result);

    const index = readFileSync(path.join(decksRoot, "field-notes", "index.ts"), "utf8");
    expect(index).toContain('"field-notes-blank"');
  });
});
