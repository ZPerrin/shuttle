import { describe, expect, it } from "vitest";
import clockwork from "../../decks/clockwork";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../workbench/canvasModel";

const EXPECTED_IDS = [
  "clockwork-title",
  "clockwork-train",
  "clockwork-linkage",
  "clockwork-escapement",
  "clockwork-epicycles",
];

describe("clockwork deck content", () => {
  it("has the five plates in narrative order on a single row", () => {
    expect(clockwork.scenes.map((scene) => scene.id)).toEqual(EXPECTED_IDS);
    const step = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;
    expect(clockwork.scenes.map(({ x, y }) => ({ x, y }))).toEqual(
      EXPECTED_IDS.map((_, index) => ({ x: index * step, y: 0 })),
    );
  });

  it("authors live custom scenes sized to the canvas slide", () => {
    for (const scene of clockwork.scenes) {
      expect(scene).not.toHaveProperty("kind");
      expect(scene.width).toBe(CANVAS_SLIDE_SIZE.width);
      expect(scene.height).toBe(CANVAS_SLIDE_SIZE.height);
      expect(scene.content).toBeTruthy();
      expect(scene.searchText).toBeTruthy();
    }
  });

  it("has one centred camera target and one route entry per scene, ids unique", () => {
    expect(clockwork.cameraTargets.map((target) => target.id)).toEqual(EXPECTED_IDS);
    expect(clockwork.route).toEqual(EXPECTED_IDS);
    expect(new Set(clockwork.scenes.map((scene) => scene.id)).size).toBe(clockwork.scenes.length);
    clockwork.cameraTargets.forEach((target, index) => {
      const scene = clockwork.scenes[index];
      expect(target.x).toBe(scene.x + scene.width / 2);
      expect(target.y).toBe(scene.y + scene.height / 2);
      expect(target.scale).toBe(1);
    });
  });
});
