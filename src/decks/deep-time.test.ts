import { describe, expect, it } from "vitest";
import deepTime from "../../decks/deep-time";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../canvas/deckLayout";

const EXPECTED_IDS = [
  "deep-time-title",
  "deep-time-strata",
  "deep-time-clock",
  "deep-time-extinctions",
  "deep-time-you",
];

describe("deep-time deck content", () => {
  it("has the five narrative slides in order", () => {
    expect(deepTime.slides.map((slide) => slide.id)).toEqual(EXPECTED_IDS);
    expect(deepTime.slideRoute).toEqual(EXPECTED_IDS);
  });

  it("lays slides out in a row of slide-sized cards with live content", () => {
    const stride = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;
    deepTime.slides.forEach((slide, index) => {
      expect(slide).not.toHaveProperty("kind");
      expect(slide.width).toBe(CANVAS_SLIDE_SIZE.width);
      expect(slide.height).toBe(CANVAS_SLIDE_SIZE.height);
      expect(slide.x).toBe(index * stride);
      expect(slide.y).toBe(0);
      expect(slide.content).toBeTruthy();
      expect(slide.searchText && slide.searchText.length).toBeTruthy();
    });
  });

  it("has one viewport target and one route entry per slide, ids unique", () => {
    expect(deepTime.viewportTargets.map((target) => target.id)).toEqual(EXPECTED_IDS);
    deepTime.viewportTargets.forEach((target, index) => {
      const slide = deepTime.slides[index];
      expect(target.x).toBe(slide.x + slide.width / 2);
      expect(target.y).toBe(slide.y + slide.height / 2);
      expect(target.scale).toBe(1);
    });
    expect(new Set(deepTime.slides.map((slide) => slide.id)).size).toBe(
      deepTime.slides.length,
    );
  });
});
