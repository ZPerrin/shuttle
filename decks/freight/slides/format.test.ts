import { describe, expect, it } from "vitest";
import { formatBytes, wireScheme } from "./format";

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
