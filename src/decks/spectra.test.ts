import { describe, expect, it } from "vitest";
import spectra from "../../decks/spectra";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../workbench/canvasModel";

const EXPECTED_IDS = [
  "spectra-aurora",
  "spectra-flow",
  "spectra-rosette",
  "spectra-plasma",
  "spectra-type",
];

/** App.test.tsx asserts exact hit counts on these; spectra must stay out. */
const RESERVED_SEARCH_TERMS = ["starfield", "great dying", "instrument"];

describe("spectra deck content", () => {
  it("ships a five-stop route in a single row", () => {
    expect(spectra.route).toEqual(EXPECTED_IDS);
    expect(spectra.scenes.map((scene) => scene.id)).toEqual(EXPECTED_IDS);
    const stride = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;
    spectra.scenes.forEach((scene, index) => {
      expect(scene.x).toBe(index * stride);
      expect(scene.y).toBe(0);
    });
  });

  it("keeps scene ids unique", () => {
    expect(new Set(spectra.scenes.map((scene) => scene.id)).size).toBe(EXPECTED_IDS.length);
  });

  it("uses live custom components in canonical slide envelopes", () => {
    for (const scene of spectra.scenes) {
      expect(scene).not.toHaveProperty("kind");
      expect(scene.width).toBe(CANVAS_SLIDE_SIZE.width);
      expect(scene.height).toBe(CANVAS_SLIDE_SIZE.height);
      expect(scene.content).toBeTruthy();
    }
  });

  it("centers one scale-1 camera target on every scene, in route order", () => {
    expect(spectra.cameraTargets.map((target) => target.id)).toEqual(EXPECTED_IDS);
    spectra.cameraTargets.forEach((target, index) => {
      const scene = spectra.scenes[index];
      expect(target.x).toBe(scene.x + scene.width / 2);
      expect(target.y).toBe(scene.y + scene.height / 2);
      expect(target.scale).toBe(1);
    });
  });

  it("gives every scene search text free of reserved terms", () => {
    for (const scene of spectra.scenes) {
      expect(scene.searchText).toBeTruthy();
      const haystack = (scene.searchText ?? "").toLowerCase();
      for (const term of RESERVED_SEARCH_TERMS) {
        expect(haystack).not.toContain(term);
      }
    }
  });
});
