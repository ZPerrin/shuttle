import { describe, expect, it } from "vitest";
import springs from "../../decks/springs";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../canvas/deckLayout";

const EXPECTED_IDS = [
  "springs-title",
  "springs-race",
  "springs-tune",
  "springs-flock",
  "springs-layout",
];

describe("springs deck content", () => {
  it("ships a five-stop route in narrative order with unique ids", () => {
    expect(springs.slideRoute).toEqual(EXPECTED_IDS);
    expect(springs.slides.map((slide) => slide.id)).toEqual(EXPECTED_IDS);
    expect(new Set(springs.slides.map((slide) => slide.id)).size).toBe(EXPECTED_IDS.length);
  });

  it("arranges canonical 960x540 slides in a row", () => {
    const step = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;
    springs.slides.forEach((slide, index) => {
      expect(slide.width).toBe(CANVAS_SLIDE_SIZE.width);
      expect(slide.height).toBe(CANVAS_SLIDE_SIZE.height);
      expect(slide.x).toBe(index * step);
      expect(slide.y).toBe(0);
    });
  });

  it("gives every slide live content and search text", () => {
    for (const slide of springs.slides) {
      expect(slide).not.toHaveProperty("kind");
      expect(slide.content).toBeTruthy();
      expect(slide.searchText).toBeTruthy();
    }
  });

  it("centers one viewport target per slide at scale 1", () => {
    expect(springs.viewportTargets.map((target) => target.id)).toEqual(EXPECTED_IDS);
    springs.viewportTargets.forEach((target, index) => {
      const slide = springs.slides[index];
      expect(target.x).toBe(slide.x + slide.width / 2);
      expect(target.y).toBe(slide.y + slide.height / 2);
      expect(target.scale).toBe(1);
    });
  });
});
