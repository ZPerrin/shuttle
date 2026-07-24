import { describe, expect, it } from "vitest";
import { IDS_ANCHOR, IMPORT_ANCHOR, SLIDES_ANCHOR } from "./anchors";
import { planScaffold } from "./planScaffold";

const anchoredIndex = `import { createElement } from "react";
import type { DeckContent } from "../../webapp/src/decks/types";
import { rowDeckContent } from "../../webapp/src/decks/rowDeckContent";
${IMPORT_ANCHOR}

const definitions = [
  ${SLIDES_ANCHOR}
];

const content: DeckContent = rowDeckContent(definitions);

export default content;
`;

const anchoredShapeTest = `const EXPECTED_IDS = [
  "field-notes-intro",
  ${IDS_ANCHOR}
];
`;

describe("planScaffold: new deck", () => {
  it("plans meta, index, shape test, and one blank slide", () => {
    const plan = planScaffold({
      kind: "deck",
      deckId: "field-notes",
      title: "Field Notes",
      template: "blank",
      brief: "Notes from the field",
    });

    if ("error" in plan) throw new Error(plan.error);
    const paths = plan.writes.map((write) => write.path).sort();
    expect(paths).toEqual([
      "field-notes/deck.meta.json",
      "field-notes/deck.shape.test.ts",
      "field-notes/index.ts",
      "field-notes/slides/Blank.tsx",
    ]);

    const index = plan.writes.find((w) => w.path === "field-notes/index.ts");
    expect(index?.contents).toContain('"field-notes-blank"');
    expect(index?.contents).toContain(SLIDES_ANCHOR);
  });

  it("plans drawing sidecars for a diagram deck", () => {
    const plan = planScaffold({
      kind: "deck",
      deckId: "atlas",
      title: "Atlas",
      template: "diagram",
    });

    if ("error" in plan) throw new Error(plan.error);
    const paths = plan.writes.map((write) => write.path).sort();
    expect(paths).toEqual([
      "atlas/deck.drawing.json",
      "atlas/deck.drawing.svg",
      "atlas/deck.meta.json",
      "atlas/deck.shape.test.ts",
      "atlas/index.ts",
    ]);
  });
});

describe("planScaffold: slide into an existing deck", () => {
  it("appends imports, entry, and expected id at the anchors", () => {
    const plan = planScaffold({
      kind: "slide",
      deckId: "field-notes",
      slug: "second-take",
      template: "blank",
      brief: "The second angle",
      existing: { indexTs: anchoredIndex, shapeTest: anchoredShapeTest, hasDrawing: false },
    });

    if ("error" in plan) throw new Error(plan.error);
    const index = plan.writes.find((w) => w.path === "field-notes/index.ts");
    expect(index?.contents).toContain('import { SecondTakeSlide } from "./slides/SecondTake";');
    expect(index?.contents).toContain('"field-notes-second-take"');

    const shapeTest = plan.writes.find((w) => w.path === "field-notes/deck.shape.test.ts");
    expect(shapeTest?.contents).toContain('"field-notes-second-take",');
  });

  it("refuses an unanchored deck", () => {
    const plan = planScaffold({
      kind: "slide",
      deckId: "drawn-overview",
      slug: "extra",
      template: "blank",
      existing: { indexTs: "export default {};", shapeTest: null, hasDrawing: false },
    });

    expect(plan).toEqual({ error: "deck does not accept scaffolded slides (no anchors)" });
  });

  it("refuses a diagram slide when the deck already has a drawing", () => {
    const plan = planScaffold({
      kind: "slide",
      deckId: "field-notes",
      slug: "map",
      template: "diagram",
      existing: { indexTs: anchoredIndex, shapeTest: anchoredShapeTest, hasDrawing: true },
    });

    expect(plan).toEqual({ error: "deck already has a drawing" });
  });
});
