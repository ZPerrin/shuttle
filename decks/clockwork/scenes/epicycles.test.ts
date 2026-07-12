import { describe, expect, it } from "vitest";
import { TAU, gearOutlinePoints, type Vec2 } from "./gears";
import {
  chainPositions,
  dft,
  reconstructPoint,
  reconstructionError,
  sortByAmplitude,
} from "./epicycles";

const square: Vec2[] = [
  { x: 1, y: 1 },
  { x: 0, y: 1 },
  { x: -1, y: 1 },
  { x: -1, y: 0 },
  { x: -1, y: -1 },
  { x: 0, y: -1 },
  { x: 1, y: -1 },
  { x: 1, y: 0 },
];

describe("fourier epicycles", () => {
  it("reconstructs the target points exactly with the full series", () => {
    const terms = dft(square);
    for (let i = 0; i < square.length; i += 1) {
      const point = reconstructPoint(terms, i / square.length);
      expect(point.x).toBeCloseTo(square[i].x, 9);
      expect(point.y).toBeCloseTo(square[i].y, 9);
    }
  });

  it("collapses a circle to a single term of frequency 1", () => {
    const n = 16;
    const radius = 2;
    const circle: Vec2[] = Array.from({ length: n }, (_, i) => ({
      x: radius * Math.cos((TAU * i) / n),
      y: radius * Math.sin((TAU * i) / n),
    }));
    const sorted = sortByAmplitude(dft(circle));
    expect(sorted[0].freq).toBe(1);
    expect(sorted[0].amp).toBeCloseTo(radius, 9);
    expect(sorted[1].amp).toBeCloseTo(0, 9);
  });

  it("closes back on the gear-outline target as terms are added", () => {
    const target = gearOutlinePoints(8, 10, 96);
    const sorted = sortByAmplitude(dft(target));

    // RMS error never rises as larger-first terms are added (Parseval),
    // and the full series lands back on the target.
    let previous = Number.POSITIVE_INFINITY;
    for (const count of [1, 4, 12, 30, sorted.length]) {
      const error = reconstructionError(sorted.slice(0, count), target);
      expect(error).toBeLessThanOrEqual(previous + 1e-9);
      previous = error;
    }
    expect(reconstructionError(sorted, target)).toBeLessThan(1e-9);
    // 30 circles are already a faithful drawing of a ~50-unit figure.
    expect(reconstructionError(sorted.slice(0, 30), target)).toBeLessThan(1.5);
  });

  it("chains joints tip-to-tip so partial sums are the running total", () => {
    const terms = sortByAmplitude(dft(square)).slice(0, 3);
    const t = 0.37;
    const joints = chainPositions(terms, t);
    expect(joints).toHaveLength(4);
    expect(joints[0]).toEqual({ x: 0, y: 0 });
    const tip = reconstructPoint(terms, t);
    expect(joints[3].x).toBeCloseTo(tip.x, 12);
    expect(joints[3].y).toBeCloseTo(tip.y, 12);

    // Each hop has the length of its term's radius.
    for (let i = 0; i < terms.length; i += 1) {
      const hop = Math.hypot(joints[i + 1].x - joints[i].x, joints[i + 1].y - joints[i].y);
      expect(hop).toBeCloseTo(terms[i].amp, 12);
    }
  });
});
