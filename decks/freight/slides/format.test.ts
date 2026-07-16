import { describe, expect, it } from "vitest";
import { barPercent, formatBytes, formatRatio, wireScheme } from "./format";

describe("formatBytes", () => {
  it("prints exact bytes under a kilobyte", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1023)).toBe("1023 B");
  });

  it("keeps one decimal below 100 KB and whole KB above", () => {
    expect(formatBytes(10 * 1024)).toBe("10.0 KB");
    expect(formatBytes(917_680)).toBe("896 KB");
  });

  it("rolls into MB with two decimals", () => {
    expect(formatBytes(1024 * 1024)).toBe("1.00 MB");
  });

  it("refuses nonsense weights", () => {
    expect(formatBytes(-1)).toBe("—");
    expect(formatBytes(Number.NaN)).toBe("—");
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

describe("wireScheme", () => {
  it("resolves dev's root-relative bundled paths to the document's wire", () => {
    expect(wireScheme("/decks/freight/assets/reel.mp4", "http://localhost:5193/")).toBe("http:");
  });

  it("reads data: off an inlined artifact URI", () => {
    expect(wireScheme("data:video/mp4;base64,AAAA", "file:///deck/index.html")).toBe("data:");
  });

  it("shrugs at unresolvable input", () => {
    expect(wireScheme("reel.mp4", "not a base")).toBe("—");
  });
});

describe("barPercent", () => {
  it("scales against the master weight", () => {
    expect(barPercent(500, 1000)).toBe(50);
    expect(barPercent(1000, 1000)).toBe(100);
  });

  it("clamps slivers to a visible floor", () => {
    expect(barPercent(1, 1_000_000)).toBe(0.75);
  });

  it("collapses to zero while measuring", () => {
    expect(barPercent(undefined, 1000)).toBe(0);
    expect(barPercent(1000, undefined)).toBe(0);
  });
});
