import { describe, expect, it } from "vitest";
import {
  calculateMetrics,
  createPredictions,
  filterBySlices,
  scoreHistogram,
} from "./modelData";

describe("facet model data", () => {
  it("is deterministic and gives every observation one row per model", () => {
    const first = createPredictions(18);
    const second = createPredictions(18);

    expect(first).toEqual(second);
    expect(first).toHaveLength(54);
    expect(new Set(first.map((row) => row.id)).size).toBe(18);
  });

  it("moves predicted positives monotonically as the threshold rises", () => {
    const rows = createPredictions(120).filter((row) => row.model === "balanced");
    const low = calculateMetrics(rows, 0.35);
    const high = calculateMetrics(rows, 0.72);

    expect(low.tp + low.fp).toBeGreaterThanOrEqual(high.tp + high.fp);
  });

  it("cross-filters slices and preserves the histogram population", () => {
    const rows = createPredictions(120).filter((row) => row.model === "balanced");
    const filtered = filterBySlices(rows, {
      region: "Europe",
      channel: "Partner",
    });
    const bins = scoreHistogram(filtered);

    expect(filtered.every((row) => row.region === "Europe" && row.channel === "Partner")).toBe(true);
    expect(bins.reduce((sum, bin) => sum + bin.positive + bin.negative, 0)).toBe(filtered.length);
  });
});
