import { describe, expect, it } from "vitest";
import {
  buildRosette,
  epitrochoidClosureTurns,
  epitrochoidPoints,
  gcd,
  modulatedRingPoints,
  pathFromPoints,
  ROSETTE_RADIUS,
} from "./rosette";

describe("gcd / closure turns", () => {
  it("computes classic wheel closures", () => {
    expect(gcd(12, 8)).toBe(4);
    expect(epitrochoidClosureTurns(6, 4)).toBe(2);
    expect(epitrochoidClosureTurns(7, 3)).toBe(3);
    expect(epitrochoidClosureTurns(8, 4)).toBe(1);
  });
});

describe("epitrochoidPoints", () => {
  it("returns samples + 1 points", () => {
    expect(epitrochoidPoints(6, 4, 2.5, 300)).toHaveLength(301);
  });

  it("closes for integer wheels: first and last points coincide", () => {
    const points = epitrochoidPoints(7, 3, 2.1, 720);
    const first = points[0];
    const last = points[points.length - 1];
    expect(last.x).toBeCloseTo(first.x, 6);
    expect(last.y).toBeCloseTo(first.y, 6);
  });

  it("never escapes the R + r + d reach", () => {
    const R = 9;
    const r = 5;
    const d = 3.4;
    const reach = R + r + d + 1e-9;
    for (const p of epitrochoidPoints(R, r, d, 500)) {
      expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(reach);
    }
  });
});

describe("modulatedRingPoints", () => {
  it("closes and stays within base ± total amplitude", () => {
    const points = modulatedRingPoints(100, 8, 6, 0.4, 3, 11, 1.1, 240);
    expect(points).toHaveLength(241);
    const first = points[0];
    const last = points[points.length - 1];
    expect(last.x).toBeCloseTo(first.x, 6);
    expect(last.y).toBeCloseTo(first.y, 6);
    for (const p of points) {
      const radius = Math.hypot(p.x, p.y);
      expect(radius).toBeGreaterThanOrEqual(100 - 11 - 1e-9);
      expect(radius).toBeLessThanOrEqual(100 + 11 + 1e-9);
    }
  });
});

describe("pathFromPoints", () => {
  it("emits a closed SVG path", () => {
    const d = pathFromPoints([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ]);
    expect(d.startsWith("M0.00 0.00")).toBe(true);
    expect(d.endsWith("Z")).toBe(true);
    expect(d).toContain("L10.00 10.00");
  });
});

describe("buildRosette", () => {
  const params = { ratio: 0.62, amplitude: 0.5 };

  it("is deterministic: same seed, same engraving", () => {
    const a = buildRosette(0xc0ffee, params);
    const b = buildRosette(0xc0ffee, params);
    expect(b).toEqual(a);
  });

  it("differs across seeds", () => {
    const a = buildRosette(1, params);
    const b = buildRosette(2, params);
    expect(a[0].d).not.toBe(b[0].d);
  });

  it("builds a dense plate of fine strokes", () => {
    const strokes = buildRosette(0x5eed, params);
    expect(strokes.length).toBeGreaterThan(180);
    for (const stroke of strokes) {
      expect(stroke.d.length).toBeGreaterThan(10);
      expect(stroke.opacity).toBeGreaterThan(0);
      expect(stroke.opacity).toBeLessThanOrEqual(0.4);
      expect(stroke.width).toBeLessThanOrEqual(0.7);
    }
    const colors = new Set(strokes.map((s) => s.color));
    expect(colors).toContain("ink");
    expect(colors).toContain("accent");
  });

  it("stays inside the plate radius", () => {
    // The path strings are absolute coordinates; scan their extremes. One
    // aggregate assertion keeps the scan fast (a per-number expect() is
    // hundreds of thousands of calls and times out under full-suite load).
    const strokes = buildRosette(0xabcdef, { ratio: 0.9, amplitude: 1 });
    let maxCoordinate = 0;
    for (const stroke of strokes) {
      const numbers = stroke.d.match(/-?\d+\.\d+/g) ?? [];
      for (const value of numbers) {
        maxCoordinate = Math.max(maxCoordinate, Math.abs(Number(value)));
      }
    }
    expect(maxCoordinate).toBeLessThanOrEqual(ROSETTE_RADIUS);
  });
});
