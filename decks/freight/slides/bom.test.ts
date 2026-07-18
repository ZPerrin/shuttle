import { describe, expect, it } from "vitest";
import { bomTotals, formatRatio } from "./bom";

describe("bomTotals", () => {
  it("sums master and packed weights across full rows", () => {
    const totals = bomTotals([
      { file: "a", masterBytes: 1000, packedBytes: 300 },
      { file: "b", masterBytes: 2000, packedBytes: 600 },
    ]);
    expect(totals.master).toBe(3000);
    expect(totals.packed).toBe(900);
  });

  it("totals only over rows where the weight is defined, never NaN", () => {
    const totals = bomTotals([
      { file: "a", masterBytes: 1000, packedBytes: 300 },
      { file: "b", masterBytes: 2000 },
    ]);
    expect(totals.master).toBe(3000);
    // Only one row carries a packed weight, so the packed total is a partial sum.
    expect(totals.packed).toBe(300);
    // With a hole in the packed column there is no honest inlined estimate.
    expect(totals.inlined).toBeUndefined();
    expect(Number.isNaN(totals.packed)).toBe(false);
  });

  it("leaves a total undefined when no row carries that weight", () => {
    const totals = bomTotals([{ file: "a" }, { file: "b" }]);
    expect(totals.master).toBeUndefined();
    expect(totals.packed).toBeUndefined();
    expect(totals.inlined).toBeUndefined();
  });

  it("offers the inlined estimate only when every row is packed, rounding up", () => {
    const totals = bomTotals([
      { file: "a", masterBytes: 1000, packedBytes: 100 },
      { file: "b", masterBytes: 2000, packedBytes: 101 },
    ]);
    // packed total 201 → 201 × 4 / 3 = 268; already whole here.
    expect(totals.inlined).toBe(268);
  });

  it("rounds the base64 surcharge up to the next whole byte", () => {
    // packed total 100 → 100 × 4 / 3 = 133.33… → 134.
    const totals = bomTotals([{ file: "a", masterBytes: 400, packedBytes: 100 }]);
    expect(totals.inlined).toBe(134);
  });

  it("has no totals at all for an empty bill", () => {
    expect(bomTotals([])).toEqual({});
  });
});

describe("formatRatio", () => {
  it("keeps one decimal under 10× and whole numbers above", () => {
    expect(formatRatio(500, 100)).toBe("5.0×");
    expect(formatRatio(938_269, 10_443)).toBe("90×");
  });

  it("reads as an em dash while either side is still measuring", () => {
    expect(formatRatio(undefined, 100)).toBe("—");
    expect(formatRatio(500, undefined)).toBe("—");
    expect(formatRatio(500, 0)).toBe("—");
  });
});
