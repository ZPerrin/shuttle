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

function seedDeck(
  id: string,
  options?: { anchored?: boolean; drawing?: boolean; ownership?: unknown },
) {
  const dir = path.join(decksRoot, id);
  mkdirSync(path.join(dir, "slides"), { recursive: true });
  const meta =
    options && "ownership" in options
      ? { id, title: id, ownership: options.ownership }
      : { id, title: id, ownership: { author: "user", deletion: "allowed" } };
  writeFileSync(path.join(dir, "deck.meta.json"), JSON.stringify(meta));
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

  it("rejects a traversal-shaped deck id before any path join", () => {
    const result = resolveScaffoldRequest(decksRoot, {
      kind: "slide",
      deckId: "../escape",
      name: "Intro",
      template: "blank",
    });
    expect(result).toEqual({ error: { status: 400, reason: "invalid deck id" } });
  });

  it("rejects an over-long brief", () => {
    const result = resolveScaffoldRequest(decksRoot, {
      kind: "deck",
      name: "Capped",
      template: "blank",
      brief: "x".repeat(501),
    });
    expect(result).toEqual({ error: { status: 400, reason: "brief too long" } });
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

  it("rejects a slide into a deck with no ownership stamp", () => {
    seedDeck("legacy", { ownership: undefined });
    const result = resolveScaffoldRequest(decksRoot, {
      kind: "slide",
      deckId: "legacy",
      name: "Intro",
      template: "blank",
    });

    expect(result).toEqual({
      error: {
        status: 409,
        reason:
          'Deck "legacy" has no ownership stamp, so Shuttle treats it as protected. New slides cannot be appended until per-slide ownership is designed.',
      },
    });
  });

  it("rejects a slide into a protected Shuttle-authored deck", () => {
    seedDeck("clockwork", { ownership: { author: "shuttle", deletion: "protected" } });
    const result = resolveScaffoldRequest(decksRoot, {
      kind: "slide",
      deckId: "clockwork",
      name: "Intro",
      template: "blank",
    });

    expect(result).toEqual({
      error: {
        status: 409,
        reason:
          '"clockwork" is a protected Shuttle demo deck and cannot be deleted from the UI. It is part of the shipped demo/Pages suite. New slides cannot be appended until per-slide ownership is designed.',
      },
    });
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

  it("refuses a slide stamp that would overwrite a hand-authored file", () => {
    seedDeck("clockwork");
    // A file already sits where the stamp for "Title Plate" would land,
    // authored by hand under an id the index doesn't happen to name — the
    // duplicate-id check (keyed on the index's registered ids) can't catch
    // this, only a direct existence check on every planned write target can.
    writeFileSync(path.join(decksRoot, "clockwork", "slides", "TitlePlate.tsx"), "// hand authored\n");

    const result = resolveScaffoldRequest(decksRoot, {
      kind: "slide",
      deckId: "clockwork",
      name: "Title Plate",
      template: "blank",
    });

    expect(result).toEqual({
      error: { status: 409, reason: 'would overwrite "clockwork/slides/TitlePlate.tsx"' },
    });
  });

  it("refuses a repeat stamp of the same slide id", async () => {
    seedDeck("host");
    const first = resolveScaffoldRequest(decksRoot, {
      kind: "slide",
      deckId: "host",
      name: "Second Take",
      template: "blank",
    });
    if ("error" in first) throw new Error(JSON.stringify(first.error));
    await executeScaffold(first);

    const second = resolveScaffoldRequest(decksRoot, {
      kind: "slide",
      deckId: "host",
      name: "Second Take",
      template: "blank",
    });

    expect(second).toEqual({
      error: { status: 409, reason: 'slide "host-second-take" already exists' },
    });
  });

  it("rejects a digit-leading name — not a valid identifier start once slugified", () => {
    const result = resolveScaffoldRequest(decksRoot, {
      kind: "deck",
      name: "2024 Review",
      template: "blank",
    });

    expect(result).toEqual({
      error: { status: 400, reason: '"2024 Review" does not slugify to a usable id' },
    });
  });

  it("rejects a name over the length cap", () => {
    const result = resolveScaffoldRequest(decksRoot, {
      kind: "deck",
      name: "x".repeat(81),
      template: "blank",
    });

    expect(result).toEqual({ error: { status: 400, reason: "name too long" } });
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
    const meta = JSON.parse(readFileSync(path.join(decksRoot, "field-notes", "deck.meta.json"), "utf8"));

    expect(index).toContain('"field-notes-blank"');
    expect(meta.ownership).toEqual({ author: "user", deletion: "allowed" });
  });
});
