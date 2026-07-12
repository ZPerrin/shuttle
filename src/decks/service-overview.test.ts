import { describe, expect, it } from "vitest";
import content from "../../decks/service-overview";
import { ARCHITECTURE_FIT_BOUNDS, fitArchitectureWorld } from "../../decks/service-overview/scenes/ArchitectureScene";
import { CANVAS_SLIDE_SIZE } from "../workbench/canvasModel";

describe("service-overview deck", () => {
  it("ships one correctly-sized interactive architecture scene", () => {
    expect(content.scenes.map((scene) => scene.id)).toEqual(["service-overview-architecture"]);
    expect(content.scenes[0]).toMatchObject({ width: CANVAS_SLIDE_SIZE.width, height: CANVAS_SLIDE_SIZE.height });
    expect(content.cameraTargets).toHaveLength(1);
    expect(content.route).toEqual(["service-overview-architecture"]);
  });

  it.each([[1920, 1080], [1366, 768], [768, 1024]])("fits the authored diagram envelope inside a %ix%i export", (width, height) => {
    const fit = fitArchitectureWorld(width, height);
    const left = fit.left + ARCHITECTURE_FIT_BOUNDS.x * fit.scale;
    const top = fit.top + ARCHITECTURE_FIT_BOUNDS.y * fit.scale;
    const right = left + ARCHITECTURE_FIT_BOUNDS.width * fit.scale;
    const bottom = top + ARCHITECTURE_FIT_BOUNDS.height * fit.scale;

    expect(left).toBeGreaterThanOrEqual(-0.001);
    expect(top).toBeGreaterThanOrEqual(-0.001);
    expect(right).toBeLessThanOrEqual(width + 0.001);
    expect(bottom).toBeLessThanOrEqual(height + 0.001);
  });
});
