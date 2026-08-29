import { describe, expect, it } from "vitest";
import {
  DENSITY_KEYS,
  habitGrid,
  habitPattern,
  LENS_CELL_PX,
  LENS_DAYS,
  LENS_KEYS,
  litCount,
  longestRun,
  YEAR_LEADING_WEEKDAY,
} from "./habitPattern";

describe("habit panel geometry", () => {
  it("draws one light per day across each lens span", () => {
    for (const lens of LENS_KEYS) {
      expect(habitGrid(lens).cells).toHaveLength(LENS_DAYS[lens]);
    }
  });

  it("lays the year out as a 53-column, 7-weekday-row wall", () => {
    const year = habitGrid("year");

    expect(year.columns).toBe(53);
    expect(year.rows).toBe(7);
    expect(year.cells[0]).toEqual({ index: 0, column: 1, row: YEAR_LEADING_WEEKDAY + 1 });
    // A column is one week: seven consecutive days walk down the rows, then the
    // eighth starts the next column.
    expect(year.cells[7 - YEAR_LEADING_WEEKDAY]).toEqual({
      index: 4,
      column: 2,
      row: 1,
    });
    expect(new Set(year.cells.map((cell) => cell.row))).toEqual(new Set([1, 2, 3, 4, 5, 6, 7]));
    expect(Math.max(...year.cells.map((cell) => cell.column))).toBe(53);
  });

  it("keeps the short spans on the app's fixed column counts", () => {
    expect(habitGrid("day").columns).toBe(1);
    expect(habitGrid("week").columns).toBe(7);
    expect(habitGrid("month").columns).toBe(10);
    expect(habitGrid("month").rows).toBe(3);
  });

  it("carries the app's real cell sizes, so the year wall is judged at 13px", () => {
    expect(LENS_CELL_PX).toEqual({ day: 132, week: 52, month: 36, year: 13 });
  });
});

describe("habit density patterns", () => {
  it("is deterministic — the same wall on every call, no Math.random, no clock", () => {
    for (const density of DENSITY_KEYS) {
      expect(habitPattern(density, "year")).toEqual(habitPattern(density, "year"));
    }
  });

  it("slices every lens out of the same run, so a lens step narrows the window", () => {
    for (const density of DENSITY_KEYS) {
      const year = habitPattern(density, "year");

      for (const lens of LENS_KEYS) {
        const span = habitPattern(density, lens);
        expect(span).toHaveLength(LENS_DAYS[lens]);
        expect(span).toEqual(year.slice(year.length - span.length));
      }
    }
  });

  it("puts the dense wall near 95% lit with a handful of real gaps", () => {
    const wall = habitPattern("dense", "year");
    const share = litCount(wall) / wall.length;

    expect(share).toBeGreaterThan(0.9);
    expect(share).toBeLessThan(0.99);
    expect(litCount(wall)).toBeLessThan(wall.length);
    // Real gaps, not single-day speckle — a lapsed week has to be visible in
    // the wall or the unlit half of a treatment never gets judged.
    expect(longestRun(wall, false)).toBeGreaterThanOrEqual(3);
  });

  it("puts the sparse wall near a third lit, in clusters rather than static", () => {
    const wall = habitPattern("sparse", "year");
    const share = litCount(wall) / wall.length;

    expect(share).toBeGreaterThan(0.25);
    expect(share).toBeLessThan(0.42);
    // Clusters and gaps, not an even scatter: independent per-day coin flips at
    // this share would essentially never produce a four-day streak plus a
    // ten-day drought.
    expect(longestRun(wall, true)).toBeGreaterThanOrEqual(4);
    expect(longestRun(wall, false)).toBeGreaterThanOrEqual(10);
  });
});
