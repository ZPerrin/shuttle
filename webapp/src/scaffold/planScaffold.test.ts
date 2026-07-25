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
    const meta = plan.writes.find((w) => w.path === "field-notes/deck.meta.json");
    expect(index?.contents).toContain('"field-notes-blank"');
    expect(index?.contents).toContain(SLIDES_ANCHOR);
    expect(JSON.parse(meta?.contents ?? "{}").ownership).toEqual({
      author: "user",
      deletion: "allowed",
    });

    // deck.meta.json is the registry's "this is a deck" signal — the dev
    // watcher must never see it before index.ts (and everything index.ts
    // depends on) already exists, so it has to land last.
    expect(plan.writes.at(-1)?.path).toBe("field-notes/deck.meta.json");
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
    expect(plan.writes.at(-1)?.path).toBe("atlas/deck.meta.json");
  });

  it("embeds a hostile test-bench brief only inside a JSON-quoted string", () => {
    // A backtick or ${...} in an operator-typed brief must never land inside
    // a backtick template literal in the *generated* source — it would break
    // the stamp or splice in a live expression when the stamped file is
    // later parsed. The brief must show up only as a JSON.stringify'd
    // constant.
    // Built by concatenation (not one literal) so the source text never
    // contains a literal `${...}` — that would just be a lint warning about
    // an accidental non-template string, not the injection this guards.
    const brief = "`escape` $" + "{process.env.HOME}";
    const plan = planScaffold({
      kind: "deck",
      deckId: "hostile",
      title: "Hostile",
      template: "test-bench",
      brief,
    });

    if ("error" in plan) throw new Error(plan.error);
    const slide = plan.writes.find((w) => w.path === "hostile/slides/TestBench.tsx");
    if (!slide) throw new Error("missing test-bench slide write");

    const quoted = JSON.stringify(brief);
    expect(slide.contents).toContain(quoted);
    // Stripping the one quoted occurrence must remove every trace of the
    // raw brief — if it appeared anywhere else (e.g. inside a backtick
    // literal), this would still find "process.env.HOME".
    expect(slide.contents.split(quoted).join("")).not.toContain("process.env.HOME");
  });
});

describe("planScaffold: slide into an existing deck", () => {
  it("appends imports, entry, and expected id at the anchors", () => {
    const plan = planScaffold({
      kind: "slide",
      deckId: "field-notes",
      slug: "second-take",
      title: "Second Take",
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

  it("threads the operator's name into a diagram slide's title, not the deck id", () => {
    const plan = planScaffold({
      kind: "slide",
      deckId: "field-notes",
      slug: "timeline",
      title: "Timeline Update",
      template: "diagram",
      existing: { indexTs: anchoredIndex, shapeTest: anchoredShapeTest, hasDrawing: false },
    });

    if ("error" in plan) throw new Error(plan.error);
    const index = plan.writes.find((w) => w.path === "field-notes/index.ts");
    expect(index?.contents).toContain('title: "Timeline Update"');
    expect(index?.contents).toContain('"field-notes-diagram"');
  });

  it("refuses an unanchored deck", () => {
    const plan = planScaffold({
      kind: "slide",
      deckId: "drawn-overview",
      slug: "extra",
      title: "Extra",
      template: "blank",
      existing: { indexTs: "export default {};", shapeTest: null, hasDrawing: false },
    });

    expect(plan).toEqual({ error: "deck does not accept scaffolded slides (no anchors)" });
  });

  it("refuses when the index is anchored but the shape test has no ids anchor", () => {
    // A half-applied stamp — index.ts rewritten while the shape test is
    // silently skipped — must never succeed with a 200; the whole request
    // is refused instead.
    const plan = planScaffold({
      kind: "slide",
      deckId: "field-notes",
      slug: "second-take",
      title: "Second Take",
      template: "blank",
      existing: { indexTs: anchoredIndex, shapeTest: "const EXPECTED_IDS = [];\n", hasDrawing: false },
    });

    expect(plan).toEqual({ error: "deck does not accept scaffolded slides (no anchors)" });
  });

  it("refuses a diagram slide when the deck already has a drawing", () => {
    const plan = planScaffold({
      kind: "slide",
      deckId: "field-notes",
      slug: "map",
      title: "Map",
      template: "diagram",
      existing: { indexTs: anchoredIndex, shapeTest: anchoredShapeTest, hasDrawing: true },
    });

    expect(plan).toEqual({ error: "deck already has a drawing" });
  });
});
