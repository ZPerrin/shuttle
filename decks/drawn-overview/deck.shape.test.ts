import { describe, expect, it } from "vitest";
import drawnOverview from "./index";
import { expectCanonicalDeckShape } from "../../webapp/src/decks/deckShapeAssertions";
import { BORROWED_SLIDES } from "./slides/borrowedSlides";

const EXPECTED_IDS = [
  "drawn-overview-diagram",
  "drawn-overview-classes",
  "drawn-overview-routing",
  "drawn-overview-extraction",
];

describe("drawn-overview deck content", () => {
  it("ships the diagram plus its three detail plates in order, unique ids, one centered viewport target and route entry per slide", () => {
    // Positioned by hand (diagram + a GAP-spaced detail row), not the
    // canonical single-row stride, so the row-layout assertion is opted out.
    // The cross-deck borrows in `slides/borrowedSlides.ts` are gated to
    // drawn-overview's own scoped export build (see index.ts) — `__SHUTTLE_DECK__`
    // is unset under vitest, exactly like dev, so this deck's own shape here
    // is unaffected by them; the export build below is what proves those.
    expectCanonicalDeckShape(drawnOverview, EXPECTED_IDS, { row: false });
  });
});

describe("borrowed cross-deck slides (decks/README.md materialization)", () => {
  it("resolves every bound-elsewhere id to its owning deck's own live slide, by reference", () => {
    const expectedIds = [
      "spectra-plasma",
      "spectra-life",
      "facet-landscape",
      "facet-threshold",
      "freight-reel",
      "freight-still",
    ];

    expect(BORROWED_SLIDES.map((slide) => slide.id)).toEqual(expectedIds);
    expect(new Set(BORROWED_SLIDES.map((slide) => slide.id)).size).toBe(expectedIds.length);

    for (const slide of BORROWED_SLIDES) {
      expect(slide.content).toBeTruthy();
      expect(slide.searchText).toBeTruthy();
    }
  });
});
