import { describe, expect, it } from "vitest";
import {
  TAU,
  gearPath,
  meshedAngle,
  meshedOmega,
  normalizeAngle,
  pitchRadius,
  solveTrain,
  toothPhaseAt,
  trainRatio,
} from "./gears";

describe("gear kinematics", () => {
  it("counter-rotates meshed wheels with omega proportional to 1/teeth", () => {
    expect(meshedOmega(1, 12, 24)).toBeCloseTo(-0.5, 12);
    expect(meshedOmega(-2, 30, 10)).toBeCloseTo(6, 12);
    // ratio magnitudes: |ω2/ω1| = N1/N2
    expect(Math.abs(meshedOmega(1, 8, 48))).toBeCloseTo(8 / 48, 12);
  });

  it("computes simple train ratios where idlers cancel except for sign", () => {
    // Two meshes: direction restored, magnitude set by the end wheels only.
    expect(trainRatio([12, 32, 20])).toBeCloseTo(12 / 20, 12);
    // One mesh: reversed.
    expect(trainRatio([24, 16])).toBeCloseTo(-1.5, 12);
  });

  it("phase-aligns a mesh so tooth phases at the contact point sum to π", () => {
    const driveTeeth = 24;
    const drivenTeeth = 16;
    const direction = 0.35;
    const driveAngle = 0.2;
    const drivenAngle = meshedAngle(driveTeeth, driveAngle, drivenTeeth, direction);

    const drivePhase = toothPhaseAt(driveTeeth, driveAngle, direction);
    const drivenPhase = toothPhaseAt(drivenTeeth, drivenAngle, direction + Math.PI);
    expect(normalizeAngle(drivePhase + drivenPhase)).toBeCloseTo(Math.PI, 9);
  });

  it("keeps the interleave invariant for all time in a solved train", () => {
    const directions = [0.35, -0.2];
    const train = solveTrain([12, 32, 20], 8, { x: 0, y: 0, angle: 0.4, omega: 1 }, directions);

    for (const t of [0, 0.7, 2.3, 11.9]) {
      for (let i = 0; i < train.length - 1; i += 1) {
        const drive = train[i];
        const driven = train[i + 1];
        const drivePhase = toothPhaseAt(drive.teeth, drive.angle + drive.omega * t, directions[i]);
        const drivenPhase = toothPhaseAt(
          driven.teeth,
          driven.angle + driven.omega * t,
          directions[i] + Math.PI,
        );
        expect(normalizeAngle(drivePhase + drivenPhase)).toBeCloseTo(Math.PI, 9);
      }
    }
  });

  it("spaces train centres by the sum of pitch radii", () => {
    const module = 6;
    const train = solveTrain([12, 32, 20], module, { x: 0, y: 0, angle: 0, omega: 1 });
    expect(train[0].radius).toBeCloseTo(pitchRadius(12, module), 12);
    for (let i = 0; i < train.length - 1; i += 1) {
      const distance = Math.hypot(train[i + 1].x - train[i].x, train[i + 1].y - train[i].y);
      expect(distance).toBeCloseTo(train[i].radius + train[i + 1].radius, 9);
    }
    // Signs alternate through the chain.
    expect(train[0].omega).toBeGreaterThan(0);
    expect(train[1].omega).toBeLessThan(0);
    expect(train[2].omega).toBeGreaterThan(0);
    expect(train[2].omega).toBeCloseTo(12 / 20, 12);
  });

  it("draws one trapezoid tooth per tooth count and closes the outline", () => {
    const path = gearPath(10, 6);
    expect(path.startsWith("M ")).toBe(true);
    expect(path.endsWith("Z")).toBe(true);
    // Each tooth contributes one tip arc and one root arc.
    expect(path.match(/A /g)).toHaveLength(20);
  });

  it("normalizes angles into [0, TAU)", () => {
    expect(normalizeAngle(-Math.PI)).toBeCloseTo(Math.PI, 12);
    expect(normalizeAngle(TAU + 0.25)).toBeCloseTo(0.25, 12);
  });
});
