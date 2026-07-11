import { describe, expect, it } from "vitest";
import demo from "../../decks/demo";
import { CANVAS_SLIDE_SIZE } from "../workbench/canvasModel";

const EXPECTED_IDS = [
  "demo-thesis",
  "demo-model",
  "demo-data",
  "demo-tokens",
  "demo-field",
];

describe("demo deck content", () => {
  it("has the five showcase scenes in order", () => {
    expect(demo.scenes.map((scene) => scene.id)).toEqual(EXPECTED_IDS);
  });

  it("authors plain scenes sized to the canvas slide", () => {
    for (const scene of demo.scenes) {
      expect(scene).not.toHaveProperty("kind");
      expect(scene.width).toBe(CANVAS_SLIDE_SIZE.width);
      expect(scene.height).toBe(CANVAS_SLIDE_SIZE.height);
      expect(scene.content).toBeTruthy();
    }
  });

  it("has one camera target and one route entry per scene, ids unique", () => {
    expect(demo.cameraTargets.map((target) => target.id)).toEqual(EXPECTED_IDS);
    expect(demo.route).toEqual(EXPECTED_IDS);
    expect(new Set(demo.scenes.map((scene) => scene.id)).size).toBe(
      demo.scenes.length,
    );
  });
});
