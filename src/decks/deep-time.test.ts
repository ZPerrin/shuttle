import { describe, expect, it } from "vitest";
import deepTime from "../../decks/deep-time";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../workbench/canvasModel";

const EXPECTED_IDS = [
  "deep-time-title",
  "deep-time-strata",
  "deep-time-clock",
  "deep-time-extinctions",
  "deep-time-you",
];

describe("deep-time deck content", () => {
  it("has the five narrative scenes in order", () => {
    expect(deepTime.scenes.map((scene) => scene.id)).toEqual(EXPECTED_IDS);
    expect(deepTime.route).toEqual(EXPECTED_IDS);
  });

  it("lays scenes out in a row of slide-sized cards with live content", () => {
    const stride = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;
    deepTime.scenes.forEach((scene, index) => {
      expect(scene).not.toHaveProperty("kind");
      expect(scene.width).toBe(CANVAS_SLIDE_SIZE.width);
      expect(scene.height).toBe(CANVAS_SLIDE_SIZE.height);
      expect(scene.x).toBe(index * stride);
      expect(scene.y).toBe(0);
      expect(scene.content).toBeTruthy();
      expect(scene.searchText && scene.searchText.length).toBeTruthy();
    });
  });

  it("has one camera target and one route entry per scene, ids unique", () => {
    expect(deepTime.cameraTargets.map((target) => target.id)).toEqual(EXPECTED_IDS);
    deepTime.cameraTargets.forEach((target, index) => {
      const scene = deepTime.scenes[index];
      expect(target.x).toBe(scene.x + scene.width / 2);
      expect(target.y).toBe(scene.y + scene.height / 2);
      expect(target.scale).toBe(1);
    });
    expect(new Set(deepTime.scenes.map((scene) => scene.id)).size).toBe(
      deepTime.scenes.length,
    );
  });
});
