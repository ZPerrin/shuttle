// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { IDS_ANCHOR, IMPORT_ANCHOR, SLIDES_ANCHOR } from "./anchors";
import { executeDelete, resolveDeleteRequest } from "./deleteFs";
import { executeScaffold, resolveScaffoldRequest } from "./scaffoldFs";

let decksRoot: string;

beforeEach(() => {
  decksRoot = mkdtempSync(path.join(tmpdir(), "shuttle-delete-"));
});

afterEach(() => {
  rmSync(decksRoot, { recursive: true, force: true });
});

async function stamp(body: unknown) {
  const resolved = resolveScaffoldRequest(decksRoot, body);
  if ("error" in resolved) throw new Error(JSON.stringify(resolved.error));
  await executeScaffold(resolved);
  return resolved;
}

async function stampDeck(name: string, template = "blank") {
  return stamp({ kind: "deck", name, template });
}

async function stampSlide(deckId: string, name: string, template = "blank") {
  return stamp({ kind: "slide", deckId, name, template });
}

function seedProtectedDeck(id: string) {
  const dir = path.join(decksRoot, id);
  mkdirSync(path.join(dir, "slides"), { recursive: true });
  writeFileSync(
    path.join(dir, "deck.meta.json"),
    JSON.stringify({
      id,
      title: id,
      ownership: { author: "shuttle", deletion: "protected" },
    }),
  );
  writeFileSync(
    path.join(dir, "index.ts"),
    `${IMPORT_ANCHOR}\nconst definitions = [\n  { id: "${id}-title", content: createElement(TitleSlide), searchText: "title" },\n  ${SLIDES_ANCHOR}\n];\n`,
  );
  writeFileSync(
    path.join(dir, "deck.shape.test.ts"),
    `const EXPECTED_IDS = [\n  "${id}-title",\n  ${IDS_ANCHOR}\n];\n`,
  );
}

describe("resolveDeleteRequest", () => {
  it("rejects malformed bodies and traversal-shaped deck ids", () => {
    expect(resolveDeleteRequest(decksRoot, null)).toHaveProperty("error");
    expect(
      resolveDeleteRequest(decksRoot, {
        intent: "plan",
        target: { kind: "deck", deckId: "../escape" },
      }),
    ).toEqual({ error: { status: 400, reason: "malformed delete request" } });
  });

  it("refuses protected and unstamped decks", async () => {
    seedProtectedDeck("clockwork");
    await stampDeck("Field Notes");
    const legacyDir = path.join(decksRoot, "legacy");
    mkdirSync(legacyDir);
    writeFileSync(path.join(legacyDir, "deck.meta.json"), JSON.stringify({ id: "legacy", title: "Legacy" }));
    writeFileSync(path.join(legacyDir, "index.ts"), "export default {};\n");

    expect(
      resolveDeleteRequest(decksRoot, {
        intent: "plan",
        target: { kind: "deck", deckId: "clockwork" },
      }),
    ).toEqual({
      error: {
        status: 409,
        reason:
          '"clockwork" is a protected Shuttle demo deck and cannot be deleted from the UI. It is part of the shipped demo/Pages suite.',
      },
    });
    expect(
      resolveDeleteRequest(decksRoot, {
        intent: "plan",
        target: { kind: "deck", deckId: "legacy" },
      }),
    ).toEqual({
      error: {
        status: 409,
        reason: 'Deck "legacy" has no ownership stamp, so Shuttle treats it as protected.',
      },
    });
  });

  it("plans and executes a user-owned deck deletion", async () => {
    seedProtectedDeck("clockwork");
    await stampDeck("Field Notes");
    const resolved = resolveDeleteRequest(decksRoot, {
      intent: "execute",
      target: { kind: "deck", deckId: "field-notes" },
    });
    if ("error" in resolved) throw new Error(JSON.stringify(resolved.error));

    expect(resolved.plan.deletePaths).toEqual(["field-notes/"]);
    await executeDelete(resolved);

    expect(existsSync(path.join(decksRoot, "field-notes"))).toBe(false);
    expect(existsSync(path.join(decksRoot, "clockwork"))).toBe(true);
  });

  it("refuses to delete the final registered deck", async () => {
    await stampDeck("Solo");

    expect(
      resolveDeleteRequest(decksRoot, {
        intent: "plan",
        target: { kind: "deck", deckId: "solo" },
      }),
    ).toEqual({ error: { status: 409, reason: "Cannot delete the final registered deck." } });
  });

  it("reverses a scaffold-shaped slide append", async () => {
    await stampDeck("Field Notes");
    await stampSlide("field-notes", "Second Take");

    const resolved = resolveDeleteRequest(decksRoot, {
      intent: "execute",
      target: { kind: "slide", deckId: "field-notes", slideId: "field-notes-second-take" },
    });
    if ("error" in resolved) throw new Error(JSON.stringify(resolved.error));

    expect(resolved.plan.writePaths).toContain("field-notes/index.ts");
    expect(resolved.plan.deletePaths).toContain("field-notes/slides/SecondTake.tsx");
    await executeDelete(resolved);

    const index = readFileSync(path.join(decksRoot, "field-notes", "index.ts"), "utf8");
    const shape = readFileSync(path.join(decksRoot, "field-notes", "deck.shape.test.ts"), "utf8");
    expect(index).not.toContain("field-notes-second-take");
    expect(shape).not.toContain("field-notes-second-take");
    expect(existsSync(path.join(decksRoot, "field-notes", "slides", "SecondTake.tsx"))).toBe(false);
    expect(existsSync(path.join(decksRoot, "field-notes", "slides", "Blank.tsx"))).toBe(true);
  });

  it("promotes a final user-owned slide deletion to deck deletion", async () => {
    await stampDeck("Solo");
    seedProtectedDeck("clockwork");

    const resolved = resolveDeleteRequest(decksRoot, {
      intent: "plan",
      target: { kind: "slide", deckId: "solo", slideId: "solo-blank" },
    });
    if ("error" in resolved) throw new Error(JSON.stringify(resolved.error));

    expect(resolved.plan.target).toEqual({ kind: "deck", deckId: "solo" });
    expect(resolved.plan.summary).toBe('Delete user-authored deck "Solo".');
    expect(resolved.plan.deletePaths).toEqual(["solo/"]);
  });

  it("refuses protected-deck slides", async () => {
    seedProtectedDeck("clockwork");

    expect(
      resolveDeleteRequest(decksRoot, {
        intent: "plan",
        target: { kind: "slide", deckId: "clockwork", slideId: "clockwork-title" },
      }),
    ).toEqual({
      error: {
        status: 409,
        reason:
          "This slide belongs to a protected Shuttle demo deck. Only user-authored slides/decks can be deleted from the UI.",
      },
    });
  });

  it("blocks deletion while another deck drawing references the target slide", async () => {
    await stampDeck("Field Notes");
    await stampSlide("field-notes", "Second Take");
    await stampDeck("Map", "diagram");
    writeFileSync(
      path.join(decksRoot, "map", "deck.drawing.json"),
      JSON.stringify({
        version: 1,
        scene: { elements: [] },
        bindings: { node: { slideIds: ["field-notes-blank"] } },
      }),
    );
    writeFileSync(
      path.join(decksRoot, "map", "deck.drawing.svg"),
      '<svg><g data-bound-slides="field-notes-blank"></g></svg>\n',
    );

    expect(
      resolveDeleteRequest(decksRoot, {
        intent: "plan",
        target: { kind: "slide", deckId: "field-notes", slideId: "field-notes-blank" },
      }),
    ).toEqual({
      error: {
        status: 409,
        reason: 'Cannot delete "field-notes-blank" while drawing bindings in map still reference it.',
      },
    });
  });

  it("prunes same-deck drawing bindings when deleting a referenced slide", async () => {
    await stampDeck("Atlas");
    await stampSlide("atlas", "Map", "diagram");
    writeFileSync(
      path.join(decksRoot, "atlas", "deck.drawing.json"),
      JSON.stringify({
        version: 1,
        scene: { elements: [] },
        bindings: { node: { slideIds: ["atlas-blank", "atlas-diagram"] } },
      }),
    );
    writeFileSync(
      path.join(decksRoot, "atlas", "deck.drawing.svg"),
      '<svg><g data-bound-slides="atlas-blank atlas-diagram"></g></svg>\n',
    );

    const resolved = resolveDeleteRequest(decksRoot, {
      intent: "execute",
      target: { kind: "slide", deckId: "atlas", slideId: "atlas-blank" },
    });
    if ("error" in resolved) throw new Error(JSON.stringify(resolved.error));

    await executeDelete(resolved);

    const drawing = JSON.parse(readFileSync(path.join(decksRoot, "atlas", "deck.drawing.json"), "utf8"));
    const svg = readFileSync(path.join(decksRoot, "atlas", "deck.drawing.svg"), "utf8");
    expect(drawing.bindings.node.slideIds).toEqual(["atlas-diagram"]);
    expect(svg).toContain('data-bound-slides="atlas-diagram"');
    expect(svg).not.toContain("atlas-blank");
  });
});
