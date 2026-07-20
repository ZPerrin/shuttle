import { describe, expect, it } from "vitest";
import theLab from "../../decks/the-lab";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../canvas/deckLayout";

const EXPECTED_IDS = ["the-lab-attention", "the-lab-chrome"];

describe("the-lab deck content", () => {
  it("ships the testbed slides in order with unique ids", () => {
    expect(theLab.slideRoute).toEqual(EXPECTED_IDS);
    expect(theLab.slides.map((slide) => slide.id)).toEqual(EXPECTED_IDS);
    expect(new Set(theLab.slides.map((slide) => slide.id)).size).toBe(EXPECTED_IDS.length);
    expect(theLab.slides).toHaveLength(EXPECTED_IDS.length);
  });

  it("lays the canonical 960x540 slides out along a single row", () => {
    theLab.slides.forEach((slide, index) => {
      expect(slide.width).toBe(CANVAS_SLIDE_SIZE.width);
      expect(slide.height).toBe(CANVAS_SLIDE_SIZE.height);
      expect(slide.x).toBe(index * (CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP));
      expect(slide.y).toBe(0);
    });
  });

  it("gives the slide live content and search text", () => {
    for (const slide of theLab.slides) {
      expect(slide.content).toBeTruthy();
      expect(slide.searchText).toBeTruthy();
    }
  });

  it("centers one viewport target per slide at scale 1", () => {
    expect(theLab.viewportTargets.map((target) => target.id)).toEqual(EXPECTED_IDS);
    theLab.viewportTargets.forEach((target, index) => {
      const slide = theLab.slides[index];
      expect(target.x).toBe(slide.x + slide.width / 2);
      expect(target.y).toBe(slide.y + slide.height / 2);
      expect(target.scale).toBe(1);
    });
  });
});
