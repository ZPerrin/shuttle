import { describe, expect, it } from "vitest";
import content from "../../../decks/service-overview";
import { ARCHITECTURE_FIT_BOUNDS, fitArchitectureWorld } from "../../../decks/service-overview/slides/ArchitectureSlide";
import { CANVAS_SLIDE_SIZE } from "../canvas/deckLayout";

describe("service-overview deck", () => {
  it("ships one correctly-sized interactive architecture slide", () => {
    expect(content.slides.map((slide) => slide.id)).toEqual(["service-overview-architecture"]);
    expect(content.slides[0]).toMatchObject({ width: CANVAS_SLIDE_SIZE.width, height: CANVAS_SLIDE_SIZE.height });
    expect(content.viewportTargets).toHaveLength(1);
    expect(content.slideRoute).toEqual(["service-overview-architecture"]);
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
