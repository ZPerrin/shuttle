import { describe, expect, it } from "vitest";
import springs from "../../decks/springs";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../workbench/canvasModel";

const EXPECTED_IDS = [
  "springs-title",
  "springs-race",
  "springs-tune",
  "springs-flock",
  "springs-layout",
];

describe("springs deck content", () => {
  it("ships a five-stop route in narrative order with unique ids", () => {
    expect(springs.route).toEqual(EXPECTED_IDS);
    expect(springs.scenes.map((scene) => scene.id)).toEqual(EXPECTED_IDS);
    expect(new Set(springs.scenes.map((scene) => scene.id)).size).toBe(EXPECTED_IDS.length);
  });

  it("arranges canonical 960x540 slides in a row", () => {
    const step = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;
    springs.scenes.forEach((scene, index) => {
      expect(scene.width).toBe(CANVAS_SLIDE_SIZE.width);
      expect(scene.height).toBe(CANVAS_SLIDE_SIZE.height);
      expect(scene.x).toBe(index * step);
      expect(scene.y).toBe(0);
    });
  });

  it("gives every scene live content and search text", () => {
    for (const scene of springs.scenes) {
      expect(scene).not.toHaveProperty("kind");
      expect(scene.content).toBeTruthy();
      expect(scene.searchText).toBeTruthy();
    }
  });

  it("centers one camera target per scene at scale 1", () => {
    expect(springs.cameraTargets.map((target) => target.id)).toEqual(EXPECTED_IDS);
    springs.cameraTargets.forEach((target, index) => {
      const scene = springs.scenes[index];
      expect(target.x).toBe(scene.x + scene.width / 2);
      expect(target.y).toBe(scene.y + scene.height / 2);
      expect(target.scale).toBe(1);
    });
  });
});
