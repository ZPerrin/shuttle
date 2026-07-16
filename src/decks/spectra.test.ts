import { describe, expect, it } from "vitest";
import spectra from "../../decks/spectra";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../canvas/deckLayout";

const EXPECTED_IDS = [
  "spectra-aurora",
  "spectra-flow",
  "spectra-rosette",
  "spectra-plasma",
  "spectra-type",
];

/** App.test.tsx asserts exact hit counts on these; spectra must stay out. */
const RESERVED_SEARCH_TERMS = ["starfield", "great dying", "instrument"];

describe("spectra deck content", () => {
  it("ships a five-stop route in a single row", () => {
    expect(spectra.slideRoute).toEqual(EXPECTED_IDS);
    expect(spectra.slides.map((slide) => slide.id)).toEqual(EXPECTED_IDS);
    const stride = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;
    spectra.slides.forEach((slide, index) => {
      expect(slide.x).toBe(index * stride);
      expect(slide.y).toBe(0);
    });
  });

  it("keeps slide ids unique", () => {
    expect(new Set(spectra.slides.map((slide) => slide.id)).size).toBe(EXPECTED_IDS.length);
  });

  it("uses live custom components in canonical slide envelopes", () => {
    for (const slide of spectra.slides) {
      expect(slide).not.toHaveProperty("kind");
      expect(slide.width).toBe(CANVAS_SLIDE_SIZE.width);
      expect(slide.height).toBe(CANVAS_SLIDE_SIZE.height);
      expect(slide.content).toBeTruthy();
    }
  });

  it("centers one scale-1 viewport target on every slide, in route order", () => {
    expect(spectra.viewportTargets.map((target) => target.id)).toEqual(EXPECTED_IDS);
    spectra.viewportTargets.forEach((target, index) => {
      const slide = spectra.slides[index];
      expect(target.x).toBe(slide.x + slide.width / 2);
      expect(target.y).toBe(slide.y + slide.height / 2);
      expect(target.scale).toBe(1);
    });
  });

  it("gives every slide search text free of reserved terms", () => {
    for (const slide of spectra.slides) {
      expect(slide.searchText).toBeTruthy();
      const haystack = (slide.searchText ?? "").toLowerCase();
      for (const term of RESERVED_SEARCH_TERMS) {
        expect(haystack).not.toContain(term);
      }
    }
  });
});
