import { describe, expect, it } from "vitest";
import { TAU } from "./gears";
import {
  GRAVITY,
  beatCount,
  beatsPerMinute,
  escapeWheelAngle,
  pendulumAngle,
  pendulumPeriod,
  tickIntensity,
} from "./escapement";

describe("escapement timing", () => {
  it("matches T = 2π√(L/g)", () => {
    expect(pendulumPeriod(1)).toBeCloseTo(2.0064, 3);
    // The seconds pendulum: L = g/π² gives exactly T = 2 s → 60 BPM.
    const secondsPendulum = GRAVITY / Math.PI ** 2;
    expect(pendulumPeriod(secondsPendulum)).toBeCloseTo(2, 12);
    expect(beatsPerMinute(secondsPendulum)).toBeCloseTo(60, 12);
  });

  it("scales the period with the square root of length", () => {
    const base = pendulumPeriod(0.4);
    expect(pendulumPeriod(1.6)).toBeCloseTo(2 * base, 12);
    expect(pendulumPeriod(0.1)).toBeCloseTo(base / 2, 12);
  });

  it("starts at full amplitude and crosses zero at each beat", () => {
    const period = 2;
    expect(pendulumAngle(0, period, 0.3)).toBeCloseTo(0.3, 12);
    expect(pendulumAngle(period / 4, period, 0.3)).toBeCloseTo(0, 12);
    expect(pendulumAngle(period / 2, period, 0.3)).toBeCloseTo(-0.3, 12);
  });

  it("counts one beat per zero-crossing", () => {
    const period = 2;
    expect(beatCount(0, period)).toBe(0);
    expect(beatCount(period / 4 - 1e-9, period)).toBe(0);
    expect(beatCount(period / 4 + 1e-9, period)).toBe(1);
    expect(beatCount((3 * period) / 4 + 1e-9, period)).toBe(2);
    expect(beatCount(period + 1e-9, period)).toBe(2);
  });

  it("advances the escape wheel exactly one tooth pitch per pendulum period", () => {
    const period = 1.7;
    const teeth = 30;
    const start = escapeWheelAngle(0, period, teeth);
    expect(start).toBe(0);
    const afterOnePeriod = escapeWheelAngle(period, period, teeth);
    expect(afterOnePeriod - start).toBeCloseTo(TAU / teeth, 9);
    const afterThree = escapeWheelAngle(3 * period, period, teeth);
    expect(afterThree).toBeCloseTo((3 * TAU) / teeth, 9);
  });

  it("moves the wheel monotonically, locked between releases", () => {
    const period = 2;
    const teeth = 24;
    let previous = escapeWheelAngle(0, period, teeth);
    for (let i = 1; i <= 400; i += 1) {
      const t = (i / 400) * 3 * period;
      const angle = escapeWheelAngle(t, period, teeth);
      expect(angle).toBeGreaterThanOrEqual(previous - 1e-12);
      previous = angle;
    }
    // Locked in the dead middle of a beat interval: no motion.
    const mid0 = escapeWheelAngle(period * 0.35, period, teeth);
    const mid1 = escapeWheelAngle(period * 0.45, period, teeth);
    expect(mid1).toBeCloseTo(mid0, 12);
  });

  it("pulses on each tick and decays", () => {
    const period = 2;
    expect(tickIntensity(0, period)).toBe(0);
    const justAfterBeat = period / 4 + 0.01;
    expect(tickIntensity(justAfterBeat, period)).toBeGreaterThan(0.9);
    const later = period / 4 + period * 0.2;
    expect(tickIntensity(later, period)).toBe(0);
  });
});
