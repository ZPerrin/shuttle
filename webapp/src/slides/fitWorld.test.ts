import { describe, expect, it } from "vitest";
import { absoluteZoomPercent, continuityView, fitWorld, parseSvgSize } from "./fitWorld";

describe("fitWorld", () => {
  it("letterboxes a wide world into a tall container", () => {
    const fit = fitWorld({ width: 200, height: 100 }, 100, 100);
    expect(fit.scale).toBe(0.5);
    expect(fit.left).toBe(0);
    expect(fit.top).toBe(25);
  });

  it("centers a small world in a large container", () => {
    const fit = fitWorld({ width: 100, height: 100 }, 300, 200);
    expect(fit.scale).toBe(2);
    expect(fit.left).toBe(50);
    expect(fit.top).toBe(0);
  });
});

describe("parseSvgSize", () => {
  it("reads width/height from the viewBox", () => {
    expect(parseSvgSize('<svg viewBox="0 0 640 480"></svg>')).toEqual({ width: 640, height: 480 });
  });

  it("falls back to 1600x900 when no viewBox parses", () => {
    expect(parseSvgSize("<svg></svg>")).toEqual({ width: 1600, height: 900 });
  });
});

describe("absoluteZoomPercent", () => {
  it("multiplies fit and view scale into a whole-number percent", () => {
    expect(absoluteZoomPercent(0.5, 2)).toBe(100);
    expect(absoluteZoomPercent(0.8, 1.25)).toBe(100);
    expect(absoluteZoomPercent(0.5, 1)).toBe(50);
  });
});

describe("continuityView", () => {
  it("lands the anchor at the container center, at total-zoom parity", () => {
    const fit = { scale: 0.5, left: 0, top: 25, width: 100, height: 100 };
    const view = continuityView(fit, 100, 100, { x: 40, y: 30, zoom: 1 });
    expect(view.scale).toBe(2);
    // Preview screen position of the anchor: fit.left/top + view.x/y +
    // anchor * (fit.scale * view.scale) must land at the container center.
    expect(fit.left + view.x + 40 * fit.scale * view.scale).toBe(50);
    expect(fit.top + view.y + 30 * fit.scale * view.scale).toBe(50);
  });

  it("stays finite when the fit is degenerate (scale 0)", () => {
    const fit = { scale: 0, left: 0, top: 0, width: 100, height: 100 };
    const view = continuityView(fit, 100, 100, { x: 40, y: 30, zoom: 1 });
    expect(view.scale).toBe(1);
    expect(Number.isFinite(view.x)).toBe(true);
    expect(Number.isFinite(view.y)).toBe(true);
  });
});
