import { describe, expect, it } from "vitest";
import { gridForViewport } from "./grid";

describe("gridForViewport", () => {
  it("tracks the viewport offset so the grid pans with the canvas", () => {
    const grid = gridForViewport({ x: 130, y: -70, scale: 1 });

    expect(grid.step).toBe(48);
    expect(grid.x).toBe(130 % 48);
    expect(grid.y).toBe(-70 % 48);
  });

  it("scales the grid with zoom", () => {
    expect(gridForViewport({ x: 0, y: 0, scale: 1.5 }).step).toBe(72);
  });

  it("re-quantizes to a coarser world step when zoomed far out", () => {
    const grid = gridForViewport({ x: 0, y: 0, scale: 0.29 });

    // 48px world cells would render at ~14px; the grid doubles its world
    // step until cells stay readable.
    expect(grid.step).toBeGreaterThanOrEqual(32);
    expect(grid.step).toBeLessThan(128);
  });

  it("re-quantizes to a finer world step when zoomed far in", () => {
    const grid = gridForViewport({ x: 0, y: 0, scale: 4 });

    expect(grid.step).toBeGreaterThanOrEqual(32);
    expect(grid.step).toBeLessThanOrEqual(128);
  });
});
