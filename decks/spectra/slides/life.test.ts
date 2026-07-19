import { describe, expect, it } from "vitest";
import { cellIndex, randomLife, stepLife, type LifeGrid } from "./life";

describe("randomLife", () => {
  it("fills a grid of the requested size at the given density, deterministically", () => {
    const rand = () => 0.1; // always below the density threshold
    const grid = randomLife(4, 3, 0.5, rand);

    expect(grid).toHaveLength(12);
    expect(grid.every((cell) => cell === true)).toBe(true);
  });

  it("leaves cells dead when the draw meets or exceeds the density", () => {
    const rand = () => 0.9; // always at/above the threshold
    expect(randomLife(3, 3, 0.5, rand).some(Boolean)).toBe(false);
  });
});

describe("stepLife", () => {
  it("evolves a vertical blinker into a horizontal blinker", () => {
    const width = 5;
    const height = 5;
    const grid: LifeGrid = Array.from({ length: width * height }, () => false);
    grid[cellIndex(2, 1, width)] = true;
    grid[cellIndex(2, 2, width)] = true;
    grid[cellIndex(2, 3, width)] = true;

    const next = stepLife(grid, width, height);
    const alive = next.flatMap((cell, index) => (cell ? [index] : []));

    expect(alive).toEqual([
      cellIndex(1, 2, width),
      cellIndex(2, 2, width),
      cellIndex(3, 2, width),
    ]);
  });

  it("does not wrap neighbors across an edge", () => {
    const grid: LifeGrid = Array.from({ length: 9 }, () => false);
    grid[cellIndex(2, 0, 3)] = true;
    grid[cellIndex(2, 1, 3)] = true;
    grid[cellIndex(2, 2, 3)] = true;

    expect(stepLife(grid, 3, 3)[cellIndex(0, 1, 3)]).toBe(false);
  });
});
