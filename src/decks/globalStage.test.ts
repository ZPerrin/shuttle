import { describe, expect, it } from "vitest";
import { getDeck } from "./registry";
import { composeGlobalStage, GLOBAL_DECK_STRIDE, GLOBAL_STAGE_ID } from "./globalStage";

describe("composeGlobalStage", () => {
  it("places every registered deck in its own collapsed horizontal stack", () => {
    const deepTime = getDeck("deep-time")!;
    const instrument = getDeck("instrument")!;
    const stage = composeGlobalStage([deepTime, instrument]);

    expect(stage.id).toBe(GLOBAL_STAGE_ID);
    expect(stage.slides).toHaveLength(deepTime.slides.length + instrument.slides.length);
    expect(stage.slides.find((slide) => slide.id === deepTime.slides[0].id)).toMatchObject({
      deckId: "deep-time",
      x: 0,
      y: 0,
    });
    expect(stage.slides.find((slide) => slide.id === deepTime.slides[1].id)).toMatchObject({
      deckId: "deep-time",
      x: 28,
      y: 22,
    });
    expect(stage.slides.find((slide) => slide.id === "instrument-tempo")).toMatchObject({
      deckId: "instrument",
      x: 0,
      y: GLOBAL_DECK_STRIDE,
    });
    expect(stage.route).toEqual([...deepTime.route, ...instrument.route]);
  });

  it("rejects cross-deck slide-id collisions", () => {
    const deepTime = getDeck("deep-time")!;

    expect(() => composeGlobalStage([deepTime, { ...deepTime, id: "copy" }])).toThrow(
      /global-stage slide ids must be unique/,
    );
  });

  it("keeps slides a deck routes out as orphans instead of re-appending them", () => {
    const deepTime = getDeck("deep-time")!;
    const instrument = getDeck("instrument")!;
    const stage = composeGlobalStage([{ ...deepTime, route: deepTime.route.slice(1) }, instrument]);

    expect(stage.route).toEqual([...deepTime.route.slice(1), ...instrument.route]);
    expect(stage.slides.map((slide) => slide.id)).toContain(deepTime.route[0]);
  });
});
