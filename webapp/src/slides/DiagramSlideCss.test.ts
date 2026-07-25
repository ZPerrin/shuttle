import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "DiagramSlide.css"), "utf8");

function blockFor(selector: string): string {
  const start = css.indexOf(selector);
  const end = css.indexOf("}", start);

  return css.slice(start, end);
}

describe("DiagramSlide CSS", () => {
  it("keeps the full SVG world pointer-transparent for canvas-owned gestures", () => {
    expect(blockFor(".diagram-slide-world {")).toContain("pointer-events: none;");
    expect(blockFor(".diagram-slide-world [data-bound-slides] {")).toContain(
      "pointer-events: none;",
    );
    expect(blockFor(".diagram-slide-world [data-hit-surface] {")).toContain(
      "pointer-events: none;",
    );
  });
});
