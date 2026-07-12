import { describe, expect, it } from "vitest";
import { getDeck } from "./registry";
import { composeGlobalStage, GLOBAL_DECK_STRIDE, GLOBAL_STAGE_ID } from "./globalStage";

describe("composeGlobalStage", () => {
  it("places every registered deck in its own collapsed horizontal stack", () => {
    const demo = getDeck("demo")!;
    const instrument = getDeck("instrument")!;
    const stage = composeGlobalStage([demo, instrument]);

    expect(stage.id).toBe(GLOBAL_STAGE_ID);
    expect(stage.scenes).toHaveLength(demo.scenes.length + instrument.scenes.length);
    expect(stage.scenes.find((scene) => scene.id === "demo-thesis")).toMatchObject({
      deckId: "demo",
      x: 0,
      y: 0,
    });
    expect(stage.scenes.find((scene) => scene.id === "demo-model")).toMatchObject({
      deckId: "demo",
      x: 28,
      y: 22,
    });
    expect(stage.scenes.find((scene) => scene.id === "instrument-tempo")).toMatchObject({
      deckId: "instrument",
      x: 0,
      y: GLOBAL_DECK_STRIDE,
    });
    expect(stage.route).toEqual([...demo.route, ...instrument.route]);
  });

  it("rejects cross-deck scene-id collisions", () => {
    const demo = getDeck("demo")!;

    expect(() => composeGlobalStage([demo, { ...demo, id: "copy" }])).toThrow(
      /global-stage scene ids must be unique/,
    );
  });

  it("keeps scenes a deck routes out as orphans instead of re-appending them", () => {
    const demo = getDeck("demo")!;
    const instrument = getDeck("instrument")!;
    const stage = composeGlobalStage([{ ...demo, route: demo.route.slice(1) }, instrument]);

    expect(stage.route).toEqual([...demo.route.slice(1), ...instrument.route]);
    expect(stage.scenes.map((scene) => scene.id)).toContain(demo.route[0]);
  });
});
