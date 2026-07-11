import { describe, expect, it } from "vitest";
import instrument from "../../decks/instrument";
import { CANVAS_SLIDE_SIZE } from "../workbench/canvasModel";

const EXPECTED_IDS = ["instrument-tempo", "instrument-voice", "instrument-life"];

describe("instrument deck content", () => {
  it("ships a three-stop playable route on a two-dimensional canvas", () => {
    expect(instrument.route).toEqual(EXPECTED_IDS);
    expect(instrument.scenes.map((scene) => scene.id)).toEqual(EXPECTED_IDS);
    expect(instrument.scenes.map(({ x, y }) => ({ x, y }))).toEqual([
      { x: 0, y: 0 },
      { x: 640, y: 1080 },
      { x: 1280, y: 0 },
    ]);
  });

  it("uses live custom components in canonical scene envelopes", () => {
    for (const scene of instrument.scenes) {
      expect(scene).not.toHaveProperty("kind");
      expect(scene.width).toBe(CANVAS_SLIDE_SIZE.width);
      expect(scene.height).toBe(CANVAS_SLIDE_SIZE.height);
      expect(scene.content).toBeTruthy();
    }
    expect(instrument.cameraTargets.map((target) => target.id)).toEqual(EXPECTED_IDS);
  });
});
