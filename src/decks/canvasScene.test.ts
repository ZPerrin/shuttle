import { describe, expect, it } from "vitest";
import { getDeck } from "./registry";
import { composeCanvasScene, GLOBAL_DECK_STRIDE, CANVAS_SCENE_ID } from "./canvasScene";

describe("composeCanvasScene", () => {
  it("places every registered deck in its own collapsed horizontal stack", () => {
    const deepTime = getDeck("deep-time")!;
    const instrument = getDeck("instrument")!;
    const scene = composeCanvasScene([deepTime, instrument]);

    expect(scene.id).toBe(CANVAS_SCENE_ID);
    expect(scene.slides).toHaveLength(deepTime.slides.length + instrument.slides.length);
    expect(scene.slides.find((slide) => slide.id === deepTime.slides[0].id)).toMatchObject({
      deckId: "deep-time",
      x: 0,
      y: 0,
    });
    expect(scene.slides.find((slide) => slide.id === deepTime.slides[1].id)).toMatchObject({
      deckId: "deep-time",
      x: 28,
      y: 22,
    });
    expect(scene.slides.find((slide) => slide.id === "instrument-tempo")).toMatchObject({
      deckId: "instrument",
      x: 0,
      y: GLOBAL_DECK_STRIDE,
    });
    expect(scene.slideRoute).toEqual([...deepTime.slideRoute, ...instrument.slideRoute]);
  });

  it("rejects cross-deck slide-id collisions", () => {
    const deepTime = getDeck("deep-time")!;

    expect(() => composeCanvasScene([deepTime, { ...deepTime, id: "copy" }])).toThrow(
      /canvas-scene slide ids must be unique/,
    );
  });

  it("keeps slides a deck routes out as orphans instead of re-appending them", () => {
    const deepTime = getDeck("deep-time")!;
    const instrument = getDeck("instrument")!;
    const scene = composeCanvasScene([{ ...deepTime, slideRoute: deepTime.slideRoute.slice(1) }, instrument]);

    expect(scene.slideRoute).toEqual([...deepTime.slideRoute.slice(1), ...instrument.slideRoute]);
    expect(scene.slides.map((slide) => slide.id)).toContain(deepTime.slideRoute[0]);
  });
});
