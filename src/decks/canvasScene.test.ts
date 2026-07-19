import { describe, expect, it } from "vitest";
import { getDeck } from "./registry";
import { composeCanvasScene, GLOBAL_DECK_STRIDE, CANVAS_SCENE_ID } from "./canvasScene";

describe("composeCanvasScene", () => {
  it("places every registered deck in its own collapsed horizontal stack", () => {
    const clockwork = getDeck("clockwork")!;
    const freight = getDeck("freight")!;
    const scene = composeCanvasScene([clockwork, freight]);

    expect(scene.id).toBe(CANVAS_SCENE_ID);
    expect(scene.slides).toHaveLength(clockwork.slides.length + freight.slides.length);
    expect(scene.slides.find((slide) => slide.id === clockwork.slides[0].id)).toMatchObject({
      deckId: "clockwork",
      x: 0,
      y: 0,
    });
    expect(scene.slides.find((slide) => slide.id === clockwork.slides[1].id)).toMatchObject({
      deckId: "clockwork",
      x: 28,
      y: 22,
    });
    expect(scene.slides.find((slide) => slide.id === "freight-doctrine")).toMatchObject({
      deckId: "freight",
      x: 0,
      y: GLOBAL_DECK_STRIDE,
    });
    expect(scene.slideRoute).toEqual([...clockwork.slideRoute, ...freight.slideRoute]);
  });

  it("rejects cross-deck slide-id collisions", () => {
    const clockwork = getDeck("clockwork")!;

    expect(() => composeCanvasScene([clockwork, { ...clockwork, id: "copy" }])).toThrow(
      /canvas-scene slide ids must be unique/,
    );
  });

  it("keeps slides a deck routes out as orphans instead of re-appending them", () => {
    const clockwork = getDeck("clockwork")!;
    const freight = getDeck("freight")!;
    const scene = composeCanvasScene([{ ...clockwork, slideRoute: clockwork.slideRoute.slice(1) }, freight]);

    expect(scene.slideRoute).toEqual([...clockwork.slideRoute.slice(1), ...freight.slideRoute]);
    expect(scene.slides.map((slide) => slide.id)).toContain(clockwork.slideRoute[0]);
  });
});
