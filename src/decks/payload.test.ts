import { describe, expect, it } from "vitest";
import payload from "../../decks/payload";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../workbench/canvasModel";

const EXPECTED_IDS = ["payload-manifest", "payload-plates", "payload-chime", "payload-ledger"];

/** App.test.tsx asserts exact search-result counts on these; payload must stay off them. */
const RESERVED_SEARCH_TERMS = ["starfield", "great dying", "instrument"];

describe("payload deck content", () => {
  it("ships a four-stop route in manifest order with unique ids", () => {
    expect(payload.route).toEqual(EXPECTED_IDS);
    expect(payload.scenes.map((scene) => scene.id)).toEqual(EXPECTED_IDS);
    expect(new Set(payload.scenes.map((scene) => scene.id)).size).toBe(EXPECTED_IDS.length);
  });

  it("lays the crates out as a slide-sized row", () => {
    const stride = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;
    payload.scenes.forEach((scene, index) => {
      expect(scene.width).toBe(CANVAS_SLIDE_SIZE.width);
      expect(scene.height).toBe(CANVAS_SLIDE_SIZE.height);
      expect(scene.x).toBe(index * stride);
      expect(scene.y).toBe(0);
      expect(scene.content).toBeTruthy();
      expect(scene).not.toHaveProperty("kind");
    });
  });

  it("centers one scale-1 camera target on every scene, in route order", () => {
    expect(payload.cameraTargets.map((target) => target.id)).toEqual(EXPECTED_IDS);
    payload.cameraTargets.forEach((target, index) => {
      const scene = payload.scenes[index];
      expect(target.x).toBe(scene.x + scene.width / 2);
      expect(target.y).toBe(scene.y + scene.height / 2);
      expect(target.scale).toBe(1);
    });
  });

  it("carries search text on every scene, clear of the reserved terms", () => {
    for (const scene of payload.scenes) {
      expect(scene.searchText).toBeTruthy();
      const haystack = (scene.searchText ?? "").toLowerCase();
      for (const term of RESERVED_SEARCH_TERMS) {
        expect(haystack).not.toContain(term);
      }
    }
  });
});
