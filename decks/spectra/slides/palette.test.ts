import { describe, expect, it } from "vitest";
import { cosPalette, hexToRgb, mixHex, rgba, rgbToHex, sampleRamp } from "./palette";

describe("hex round-trip", () => {
  it("parses and reprints", () => {
    expect(rgbToHex(hexToRgb("#1b3a8c"))).toBe("#1b3a8c");
    expect(hexToRgb("#fff")).toEqual({ r: 255, g: 255, b: 255 });
  });
});

describe("mixHex", () => {
  it("returns the endpoints at t=0 and t=1 and clamps beyond", () => {
    expect(mixHex("#000000", "#ffffff", 0)).toBe("#000000");
    expect(mixHex("#000000", "#ffffff", 1)).toBe("#ffffff");
    expect(mixHex("#000000", "#ffffff", -3)).toBe("#000000");
    expect(mixHex("#000000", "#ffffff", 42)).toBe("#ffffff");
  });

  it("lands midway at t=0.5", () => {
    const mid = hexToRgb(mixHex("#000000", "#ffffff", 0.5));
    expect(mid.r).toBeGreaterThanOrEqual(127);
    expect(mid.r).toBeLessThanOrEqual(128);
  });
});

describe("sampleRamp", () => {
  const ramp = ["#1b3a8c", "#27b3c9", "#f5e39a"];

  it("hits the first and last stops at the ends", () => {
    expect(sampleRamp(ramp, 0)).toBe("#1b3a8c");
    expect(sampleRamp(ramp, 1)).toBe("#f5e39a");
    expect(sampleRamp(ramp, -1)).toBe("#1b3a8c");
    expect(sampleRamp(ramp, 2)).toBe("#f5e39a");
  });

  it("hits interior stops exactly", () => {
    expect(sampleRamp(ramp, 0.5)).toBe("#27b3c9");
  });

  it("tolerates a single-stop ramp", () => {
    expect(sampleRamp(["#123456"], 0.7)).toBe("#123456");
  });
});

describe("rgba", () => {
  it("formats a canvas-ready color and clamps alpha", () => {
    expect(rgba("#ff0080", 0.5)).toBe("rgba(255, 0, 128, 0.5)");
    expect(rgba("#ffffff", 9)).toBe("rgba(255, 255, 255, 1)");
  });
});

describe("cosPalette", () => {
  const a = [0.5, 0.5, 0.5] as const;
  const b = [0.5, 0.5, 0.5] as const;
  const c = [1, 1, 1] as const;
  const d = [0, 0.25, 0.6] as const;

  it("stays inside [0, 1] on every channel", () => {
    for (let t = -2; t <= 2; t += 0.05) {
      for (const channel of cosPalette(t, a, b, c, d)) {
        expect(channel).toBeGreaterThanOrEqual(0);
        expect(channel).toBeLessThanOrEqual(1);
      }
    }
  });

  it("is periodic with period 1 when c = 1", () => {
    const p0 = cosPalette(0.3, a, b, c, d);
    const p1 = cosPalette(1.3, a, b, c, d);
    expect(p1[0]).toBeCloseTo(p0[0], 10);
    expect(p1[1]).toBeCloseTo(p0[1], 10);
    expect(p1[2]).toBeCloseTo(p0[2], 10);
  });
});
