import { describe, expect, it } from "vitest";
import freight from "../../decks/freight";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../canvas/deckLayout";

const EXPECTED_IDS = [
  "freight-doctrine",
  "freight-reel",
  "freight-plates",
  "freight-chime",
  "freight-scale",
];

/** App.test.tsx asserts exact search-result counts on these; freight must stay off them. */
const RESERVED_SEARCH_TERMS = ["starfield", "great dying", "instrument"];

describe("freight deck content", () => {
  it("ships a five-stop route in doctrine order with unique ids", () => {
    expect(freight.slideRoute).toEqual(EXPECTED_IDS);
    expect(freight.slides.map((slide) => slide.id)).toEqual(EXPECTED_IDS);
    expect(new Set(freight.slides.map((slide) => slide.id)).size).toBe(EXPECTED_IDS.length);
  });

  it("lays the crates out as a slide-sized row", () => {
    const stride = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;
    freight.slides.forEach((slide, index) => {
      expect(slide.width).toBe(CANVAS_SLIDE_SIZE.width);
      expect(slide.height).toBe(CANVAS_SLIDE_SIZE.height);
      expect(slide.x).toBe(index * stride);
      expect(slide.y).toBe(0);
      expect(slide.content).toBeTruthy();
      expect(slide).not.toHaveProperty("kind");
    });
  });

  it("centers one scale-1 viewport target on every slide, in route order", () => {
    expect(freight.viewportTargets.map((target) => target.id)).toEqual(EXPECTED_IDS);
    freight.viewportTargets.forEach((target, index) => {
      const slide = freight.slides[index];
      expect(target.x).toBe(slide.x + slide.width / 2);
      expect(target.y).toBe(slide.y + slide.height / 2);
      expect(target.scale).toBe(1);
    });
  });

  it("carries search text on every slide, clear of the reserved terms", () => {
    for (const slide of freight.slides) {
      expect(slide.searchText).toBeTruthy();
      const haystack = (slide.searchText ?? "").toLowerCase();
      for (const term of RESERVED_SEARCH_TERMS) {
        expect(haystack).not.toContain(term);
      }
    }
  });
});
