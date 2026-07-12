import { describe, expect, it } from "vitest";
import { TAU } from "./gears";
import {
  circleIntersections,
  classifyGrashof,
  crankArc,
  solveFourBar,
  sweepCouplerCurve,
  type FourBar,
} from "./linkage";

describe("four-bar linkage", () => {
  it("solves the hand-checked 3-4-5 configuration", () => {
    // Crank pivot at (-1,0), crank 1 at angle 0 puts B at the origin;
    // coupler 3 about B and rocker 4 about D=(5,0) meet at (1.8, ±2.4).
    const fourBar: FourBar = {
      groundA: { x: -1, y: 0 },
      groundD: { x: 5, y: 0 },
      crank: 1,
      coupler: 3,
      rocker: 4,
    };
    const pose = solveFourBar(fourBar, 0, 1, { along: 0.5, across: 0 });
    expect(pose).not.toBeNull();
    expect(pose!.b.x).toBeCloseTo(0, 12);
    expect(pose!.b.y).toBeCloseTo(0, 12);
    expect(pose!.c.x).toBeCloseTo(1.8, 12);
    expect(pose!.c.y).toBeCloseTo(2.4, 12);
    // Coupler midpoint.
    expect(pose!.pen.x).toBeCloseTo(0.9, 12);
    expect(pose!.pen.y).toBeCloseTo(1.2, 12);

    const crossed = solveFourBar(fourBar, 0, -1);
    expect(crossed!.c.y).toBeCloseTo(-2.4, 12);
  });

  it("preserves bar lengths across the sweep", () => {
    const fourBar: FourBar = {
      groundA: { x: 0, y: 0 },
      groundD: { x: 4, y: 0 },
      crank: 2,
      coupler: 6,
      rocker: 5,
    };
    for (const theta of [0.1, 1.3, 2.9, 4.4, 6.1]) {
      const pose = solveFourBar(fourBar, theta);
      expect(pose).not.toBeNull();
      const crank = Math.hypot(pose!.b.x, pose!.b.y);
      const coupler = Math.hypot(pose!.c.x - pose!.b.x, pose!.c.y - pose!.b.y);
      const rocker = Math.hypot(pose!.c.x - 4, pose!.c.y);
      expect(crank).toBeCloseTo(2, 9);
      expect(coupler).toBeCloseTo(6, 9);
      expect(rocker).toBeCloseTo(5, 9);
    }
  });

  it("returns null when the loop cannot close", () => {
    const fourBar: FourBar = {
      groundA: { x: 0, y: 0 },
      groundD: { x: 10, y: 0 },
      crank: 1,
      coupler: 2,
      rocker: 2,
    };
    expect(solveFourBar(fourBar, 0)).toBeNull();
    expect(circleIntersections({ x: 0, y: 0 }, 1, { x: 10, y: 0 }, 1)).toBeNull();
    // Concentric circles never meet either.
    expect(circleIntersections({ x: 0, y: 0 }, 1, { x: 0, y: 0 }, 2)).toBeNull();
  });

  it("classifies Grashof cases", () => {
    // s + l = 8 < p + q = 9, shortest link is the crank.
    expect(classifyGrashof({ crank: 2, coupler: 6, rocker: 5, ground: 4 })).toMatchObject({
      grashof: true,
      type: "crank-rocker",
    });
    // Shortest link is the ground: both side links rotate fully.
    expect(classifyGrashof({ crank: 4.5, coupler: 4, rocker: 5, ground: 2 })).toMatchObject({
      grashof: true,
      type: "double-crank",
    });
    // s + l = 6 > p + q ≈ 5.66: nothing rotates fully.
    expect(
      classifyGrashof({ crank: 1, coupler: 2.83, rocker: 2.83, ground: 5 }),
    ).toMatchObject({ grashof: false, type: "triple-rocker" });
    // Parallelogram: s + l = p + q.
    expect(classifyGrashof({ crank: 1, coupler: 2, rocker: 1, ground: 2 })).toMatchObject({
      grashof: true,
      type: "change-point",
    });
  });

  it("finds a full crank circle for a crank-rocker and a bounded arc otherwise", () => {
    const crankRocker: FourBar = {
      groundA: { x: 0, y: 0 },
      groundD: { x: 4, y: 0 },
      crank: 2,
      coupler: 6,
      rocker: 5,
    };
    expect(crankArc(crankRocker).full).toBe(true);

    const tripleRocker: FourBar = {
      groundA: { x: 0, y: 0 },
      groundD: { x: 5, y: 0 },
      crank: 1,
      coupler: 2.83,
      rocker: 2.83,
    };
    const arc = crankArc(tripleRocker);
    expect(arc.full).toBe(false);
    expect(arc.span).toBeGreaterThan(0);
    expect(arc.span).toBeLessThan(TAU);
    // Every angle inside the reported arc must actually assemble.
    for (let i = 0; i <= 20; i += 1) {
      const theta = arc.start + (arc.span * i) / 20;
      expect(solveFourBar(tripleRocker, theta)).not.toBeNull();
    }

    const impossible: FourBar = {
      groundA: { x: 0, y: 0 },
      groundD: { x: 20, y: 0 },
      crank: 1,
      coupler: 2,
      rocker: 2,
    };
    expect(crankArc(impossible).span).toBe(0);
  });

  it("sweeps a closed coupler curve for a crank-rocker", () => {
    const fourBar: FourBar = {
      groundA: { x: 0, y: 0 },
      groundD: { x: 4, y: 0 },
      crank: 2,
      coupler: 6,
      rocker: 5,
    };
    const sweep = sweepCouplerCurve(fourBar, 1, { along: 0.5, across: 1 }, 120);
    expect(sweep).toHaveLength(121);
    expect(sweep.every((sample) => sample.pose !== null)).toBe(true);
    const first = sweep[0].pose!.pen;
    const last = sweep[sweep.length - 1].pose!.pen;
    expect(first.x).toBeCloseTo(last.x, 9);
    expect(first.y).toBeCloseTo(last.y, 9);
  });
});
