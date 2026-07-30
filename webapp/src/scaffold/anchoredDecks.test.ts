import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { IDS_ANCHOR, IMPORT_ANCHOR, SLIDES_ANCHOR } from "./anchors";
import { planScaffold } from "./planScaffold";

const decksRoot = path.resolve(__dirname, "../../../decks");
const ANCHORED = ["clockwork", "spectra", "freight", "the-lab", "facet", "websites"];

describe("shipped anchored decks", () => {
  for (const deckId of ANCHORED) {
    it(`${deckId} carries the stamp anchors and accepts a planned append`, () => {
      const indexTs = readFileSync(path.join(decksRoot, deckId, "index.ts"), "utf8");
      const shapeTest = readFileSync(
        path.join(decksRoot, deckId, "deck.shape.test.ts"),
        "utf8",
      );

      expect(indexTs).toContain(IMPORT_ANCHOR);
      expect(indexTs).toContain(SLIDES_ANCHOR);
      expect(shapeTest).toContain(IDS_ANCHOR);

      const plan = planScaffold({
        kind: "slide",
        deckId,
        slug: "probe",
        title: "Probe",
        template: "blank",
        existing: { indexTs, shapeTest, hasDrawing: false },
      });

      expect(plan).not.toHaveProperty("error");
    });
  }

  it("drawn-overview stays unanchored by design", () => {
    const indexTs = readFileSync(path.join(decksRoot, "drawn-overview", "index.ts"), "utf8");
    expect(indexTs).not.toContain(IMPORT_ANCHOR);
  });
});
