import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/** Stylesheet contract tests for the invariants jsdom can't compute live —
 *  the graduated chrome's containment floor and the contiguous hover lift. */
const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "ChromeSystem.css"), "utf8");

function blockFor(selector: string): string {
  const start = css.indexOf(selector);
  expect(start).toBeGreaterThanOrEqual(0);
  const end = css.indexOf("}", start);
  return css.slice(start, end);
}

describe("chrome system CSS contract", () => {
  it("keeps the containment floor: drawers and shelf panels scroll instead of painting outside", () => {
    const scrollBlock = blockFor(".chr-drawer,\n.chr-shelf-panel {");
    expect(scrollBlock).toContain("overflow: auto;");
    expect(scrollBlock).toContain("scrollbar-width: thin;");
  });

  it("clamps drawers to the remaining run of their edge (offset-aware)", () => {
    expect(css).toContain(
      'max-height: calc(100cqh * (1 - var(--chr-rail-offset, 0.3)));',
    );
    expect(css).toContain('max-width: calc(100cqw * (1 - var(--chr-rail-offset, 0)));');
  });

  it("clamps bank panels by the measured remaining run, offset-derived as fallback", () => {
    const sidePanelBlock = blockFor('.chr-rail[data-edge="left"] .chr-shelf-panel,');
    expect(sidePanelBlock).toContain("--chr-shelf-remaining");
    expect(sidePanelBlock).toContain("100cqh * (1 - var(--chr-rail-offset, 0.3)) - var(--shuttle-space-4, 1rem)");
  });

  it("hover-lifts by growing the tab from its seated edge, never translating off it", () => {
    const hoverBlock = blockFor('.chr-tab[data-edge="bottom"]:hover,');
    expect(hoverBlock).toContain(
      "height: calc(var(--chr-tab-depth, 30px) + var(--chr-hover-lift, 1px));",
    );
    expect(hoverBlock).toContain("transform: translateY(0);");
    expect(hoverBlock).not.toContain("translateY(calc(-1");
  });

  it("keeps the open strip tab token-sized so its 1px drawer lap stays exact", () => {
    const openStripTab = blockFor(
      '.chr-rail[data-mode="strip"][data-edge="left"] .chr-strip .chr-tab[aria-expanded="true"]',
    );
    expect(openStripTab).toContain("width: var(--chr-tab-depth, 30px);");
  });
});
