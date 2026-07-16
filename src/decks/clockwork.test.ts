import { describe, expect, it } from "vitest";
import clockwork from "../../decks/clockwork";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../canvas/deckLayout";

const EXPECTED_IDS = [
  "clockwork-title",
  "clockwork-train",
  "clockwork-linkage",
  "clockwork-escapement",
  "clockwork-epicycles",
];

describe("clockwork deck content", () => {
  it("has the five plates in narrative order on a single row", () => {
    expect(clockwork.slides.map((slide) => slide.id)).toEqual(EXPECTED_IDS);
    const step = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;
    expect(clockwork.slides.map(({ x, y }) => ({ x, y }))).toEqual(
      EXPECTED_IDS.map((_, index) => ({ x: index * step, y: 0 })),
    );
  });

  it("authors live custom slides sized to the canvas slide", () => {
    for (const slide of clockwork.slides) {
      expect(slide).not.toHaveProperty("kind");
      expect(slide.width).toBe(CANVAS_SLIDE_SIZE.width);
      expect(slide.height).toBe(CANVAS_SLIDE_SIZE.height);
      expect(slide.content).toBeTruthy();
      expect(slide.searchText).toBeTruthy();
    }
  });

  it("has one centred viewport target and one route entry per slide, ids unique", () => {
    expect(clockwork.viewportTargets.map((target) => target.id)).toEqual(EXPECTED_IDS);
    expect(clockwork.slideRoute).toEqual(EXPECTED_IDS);
    expect(new Set(clockwork.slides.map((slide) => slide.id)).size).toBe(clockwork.slides.length);
    clockwork.viewportTargets.forEach((target, index) => {
      const slide = clockwork.slides[index];
      expect(target.x).toBe(slide.x + slide.width / 2);
      expect(target.y).toBe(slide.y + slide.height / 2);
      expect(target.scale).toBe(1);
    });
  });
});
