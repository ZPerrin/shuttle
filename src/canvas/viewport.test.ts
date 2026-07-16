import { describe, expect, it } from "vitest";
import {
  clampScale,
  DEFAULT_VIEWPORT,
  focusViewportTarget,
  MAX_SCALE,
  MIN_SCALE,
  panViewport,
  resetViewport,
  zoomAtPoint,
} from "./viewport";

describe("viewport", () => {
  it("exports scale bounds and a default viewport", () => {
    // 0.1 leaves room for whole-deck overviews on small windows.
    expect(MIN_SCALE).toBe(0.1);
    expect(MAX_SCALE).toBe(4);
    expect(DEFAULT_VIEWPORT).toEqual({ x: 0, y: 0, scale: 1 });
  });

  it("clamps scale after rounding to four decimals", () => {
    expect(clampScale(1.23456)).toBe(1.2346);
    expect(clampScale(0.09999)).toBe(0.1);
    expect(clampScale(4.00009)).toBe(4);
  });

  it("returns a fresh viewport when resetting", () => {
    const next = resetViewport();

    expect(next).toEqual(DEFAULT_VIEWPORT);
    expect(next).not.toBe(DEFAULT_VIEWPORT);
  });

  it("pans in screen space without changing scale", () => {
    expect(panViewport({ x: 12, y: -4, scale: 1.5 }, { dx: 20, dy: -6 })).toEqual({
      x: 32,
      y: -10,
      scale: 1.5,
    });
  });

  it("zooms around a screen point while keeping that point stable", () => {
    expect(
      zoomAtPoint(
        { x: 0, y: 0, scale: 1 },
        {
        point: { x: 400, y: 300 },
        nextScale: 2,
        },
      ),
    ).toEqual({ x: -400, y: -300, scale: 2 });
  });

  it("focuses a viewport target in the viewport center at its scale", () => {
    expect(
      focusViewportTarget(
        { id: "intro", x: 800, y: 400, scale: 0.8 },
        { width: 1200, height: 800 },
      ),
    ).toEqual({ x: -40, y: 80, scale: 0.8 });
  });
});
