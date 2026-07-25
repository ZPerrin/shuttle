import { describe, expect, it } from "vitest";
import { IDS_ANCHOR, IMPORT_ANCHOR, insertAbove, SLIDES_ANCHOR } from "./anchors";

describe("insertAbove", () => {
  it("inserts the text on its own line above the anchor, preserving indentation", () => {
    const source = `const definitions = [\n  // shuttle:scaffold-slides\n];\n`;
    const result = insertAbove(source, SLIDES_ANCHOR, "  { id: \"x\" },");
    expect(result).toBe(`const definitions = [\n  { id: "x" },\n  // shuttle:scaffold-slides\n];\n`);
  });

  it("returns null when the anchor is missing", () => {
    expect(insertAbove("nothing here", IMPORT_ANCHOR, "import x;")).toBeNull();
  });

  it("exposes the three anchor literals", () => {
    expect(IMPORT_ANCHOR).toContain("scaffold-imports");
    expect(SLIDES_ANCHOR).toContain("scaffold-slides");
    expect(IDS_ANCHOR).toContain("scaffold-ids");
  });
});
