import { describe, expect, it } from "vitest";
import instrument from "../../decks/instrument";
import { CANVAS_SLIDE_SIZE } from "../canvas/deckLayout";

const EXPECTED_IDS = ["instrument-tempo", "instrument-voice", "instrument-life"];

describe("instrument deck content", () => {
  it("ships a three-stop playable route on a two-dimensional canvas", () => {
    expect(instrument.slideRoute).toEqual(EXPECTED_IDS);
    expect(instrument.slides.map((slide) => slide.id)).toEqual(EXPECTED_IDS);
    expect(instrument.slides.map(({ x, y }) => ({ x, y }))).toEqual([
      { x: 0, y: 0 },
      { x: 640, y: 1080 },
      { x: 1280, y: 0 },
    ]);
  });

  it("uses live custom components in canonical slide envelopes", () => {
    for (const slide of instrument.slides) {
      expect(slide).not.toHaveProperty("kind");
      expect(slide.width).toBe(CANVAS_SLIDE_SIZE.width);
      expect(slide.height).toBe(CANVAS_SLIDE_SIZE.height);
      expect(slide.content).toBeTruthy();
    }
    expect(instrument.viewportTargets.map((target) => target.id)).toEqual(EXPECTED_IDS);
  });
});
