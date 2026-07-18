import { describe, expect, it } from "vitest";
import { downsamplePeaks, peaksToPath } from "./waveform";

describe("downsamplePeaks", () => {
  it("returns one min/max pair per bucket", () => {
    const samples = Float32Array.from({ length: 1000 }, (_, index) => Math.sin(index / 10));
    const peaks = downsamplePeaks(samples, 50);
    expect(peaks).toHaveLength(50);
    for (const peak of peaks) {
      expect(peak.max).toBeGreaterThanOrEqual(peak.min);
      expect(peak.max).toBeLessThanOrEqual(1);
      expect(peak.min).toBeGreaterThanOrEqual(-1);
    }
  });

  it("captures the extremes inside each bucket", () => {
    const samples = new Float32Array([0, 0.5, -0.5, 0, 1, -1, 0, 0]);
    const peaks = downsamplePeaks(samples, 2);
    expect(peaks[0]).toEqual({ min: -0.5, max: 0.5 });
    expect(peaks[1]).toEqual({ min: -1, max: 1 });
  });

  it("never returns more buckets than samples", () => {
    expect(downsamplePeaks(new Float32Array([0.25, -0.25]), 10)).toHaveLength(2);
  });

  it("handles empty and degenerate input", () => {
    expect(downsamplePeaks(new Float32Array(0), 10)).toEqual([]);
    expect(downsamplePeaks(new Float32Array(4), 0)).toEqual([]);
    expect(downsamplePeaks(new Float32Array(4), Number.NaN)).toEqual([]);
  });
});

describe("peaksToPath", () => {
  it("draws a closed band across the full box", () => {
    const path = peaksToPath(
      [
        { min: -1, max: 1 },
        { min: -0.5, max: 0.5 },
      ],
      100,
      50,
    );
    expect(path.startsWith("M ")).toBe(true);
    expect(path.endsWith("Z")).toBe(true);
    // First bucket: centered at x=25, max at the top edge, min at the bottom.
    expect(path).toContain("M 25.00 0.00");
    expect(path).toContain("L 25.00 50.00");
    // Second bucket: centered at x=75, half amplitude.
    expect(path).toContain("L 75.00 12.50");
    expect(path).toContain("L 75.00 37.50");
  });

  it("clamps out-of-range samples to the box", () => {
    const path = peaksToPath([{ min: -4, max: 4 }], 10, 20);
    expect(path).toContain("M 5.00 0.00");
    expect(path).toContain("L 5.00 20.00");
  });

  it("returns an empty path when there is nothing to draw", () => {
    expect(peaksToPath([], 100, 50)).toBe("");
    expect(peaksToPath([{ min: 0, max: 0 }], 0, 50)).toBe("");
  });
});
