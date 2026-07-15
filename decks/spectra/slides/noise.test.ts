import { describe, expect, it } from "vitest";
import { curl2, fbm2, hash2, valueNoise2 } from "./noise";
import { mulberry32 } from "./rng";

describe("hash2", () => {
  it("is deterministic and seed-sensitive", () => {
    expect(hash2(12, -34, 5)).toBe(hash2(12, -34, 5));
    expect(hash2(12, -34, 5)).not.toBe(hash2(12, -34, 6));
    expect(hash2(12, -34)).not.toBe(hash2(-34, 12));
  });

  it("stays in [0, 1)", () => {
    for (let x = -20; x <= 20; x += 3) {
      for (let y = -20; y <= 20; y += 3) {
        const v = hash2(x, y, 42);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(1);
      }
    }
  });
});

describe("valueNoise2 / fbm2", () => {
  it("bounds the field to [-1, 1] over a wide sample", () => {
    const rng = mulberry32(2026);
    for (let i = 0; i < 3000; i += 1) {
      const x = (rng() - 0.5) * 200;
      const y = (rng() - 0.5) * 200;
      const n = valueNoise2(x, y, 7);
      const f = fbm2(x, y, 7);
      expect(Math.abs(n)).toBeLessThanOrEqual(1);
      expect(Math.abs(f)).toBeLessThanOrEqual(1);
    }
  });

  it("actually varies (not a constant field)", () => {
    const samples: number[] = [];
    for (let i = 0; i < 200; i += 1) {
      samples.push(fbm2(i * 0.37, i * 0.61, 3));
    }
    const min = Math.min(...samples);
    const max = Math.max(...samples);
    expect(max - min).toBeGreaterThan(0.5);
  });

  it("is continuous: nearby points give nearby values", () => {
    const a = valueNoise2(4.2, -1.7, 9);
    const b = valueNoise2(4.2001, -1.7001, 9);
    expect(Math.abs(a - b)).toBeLessThan(0.01);
  });
});

describe("curl2", () => {
  it("is deterministic and finite", () => {
    const a = curl2(3.1, 4.1, 5);
    const b = curl2(3.1, 4.1, 5);
    expect(a).toEqual(b);
    expect(Number.isFinite(a.x)).toBe(true);
    expect(Number.isFinite(a.y)).toBe(true);
  });

  it("produces a swirling (non-degenerate) field", () => {
    let magnitude = 0;
    for (let i = 0; i < 100; i += 1) {
      const v = curl2(i * 0.83, i * 0.29, 12);
      magnitude += Math.hypot(v.x, v.y);
    }
    expect(magnitude / 100).toBeGreaterThan(0.1);
  });
});
