import { describe, expect, it } from "vitest";
import { formatSeed, mulberry32, randomInt, randomPick, randomRange } from "./rng";

describe("mulberry32", () => {
  it("reproduces the same sequence for the same seed", () => {
    const a = mulberry32(0x5eed);
    const b = mulberry32(0x5eed);
    const first = Array.from({ length: 16 }, () => a());
    const second = Array.from({ length: 16 }, () => b());
    expect(second).toEqual(first);
  });

  it("diverges for different seeds", () => {
    const a = mulberry32(1);
    const b = mulberry32(2);
    const seqA = Array.from({ length: 8 }, () => a());
    const seqB = Array.from({ length: 8 }, () => b());
    expect(seqA).not.toEqual(seqB);
  });

  it("stays in [0, 1) and actually spreads out", () => {
    const rng = mulberry32(99);
    const values = Array.from({ length: 2000 }, () => rng());
    for (const v of values) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    const mean = values.reduce((s, v) => s + v, 0) / values.length;
    expect(mean).toBeGreaterThan(0.45);
    expect(mean).toBeLessThan(0.55);
  });
});

describe("helpers", () => {
  it("randomRange respects its bounds", () => {
    const rng = mulberry32(7);
    for (let i = 0; i < 500; i += 1) {
      const v = randomRange(rng, -3, 5);
      expect(v).toBeGreaterThanOrEqual(-3);
      expect(v).toBeLessThan(5);
    }
  });

  it("randomInt is inclusive on both ends", () => {
    const rng = mulberry32(11);
    const seen = new Set<number>();
    for (let i = 0; i < 1000; i += 1) {
      const v = randomInt(rng, 2, 4);
      expect([2, 3, 4]).toContain(v);
      seen.add(v);
    }
    expect(seen.size).toBe(3);
  });

  it("randomPick only returns members", () => {
    const rng = mulberry32(13);
    const items = ["a", "b", "c"] as const;
    for (let i = 0; i < 100; i += 1) {
      expect(items).toContain(randomPick(rng, items));
    }
  });

  it("formatSeed stamps a stable 8-hex plate number", () => {
    expect(formatSeed(0x5eed)).toBe("00005EED");
    expect(formatSeed(0xffffffff)).toBe("FFFFFFFF");
  });
});
