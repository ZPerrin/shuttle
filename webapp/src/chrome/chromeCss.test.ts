import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/** Stylesheet contract tests for the invariants jsdom can't compute live —
 *  the graduated chrome's containment floor and the contiguous hover lift. */
const cssDir = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(cssDir, "ChromeSystem.css"), "utf8");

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
      'max-height: calc(100cqh * (1 - var(--chr-rail-offset, var(--chr-rail-offset-default))));',
    );
    expect(css).toContain('max-width: calc(100cqw * (1 - var(--chr-rail-offset, 0)));');
  });

  it("clamps bank panels by the measured remaining run, offset-derived as fallback", () => {
    const sidePanelBlock = blockFor('.chr-rail[data-edge="left"] .chr-shelf-panel,');
    expect(sidePanelBlock).toContain("--chr-shelf-remaining");
    expect(sidePanelBlock).toContain(
      "100cqh * (1 - var(--chr-rail-offset, var(--chr-rail-offset-default))) - var(--shuttle-space-4, 1rem)",
    );
  });

  it("hover-lifts by growing the tab from its seated edge, never translating off it", () => {
    const hoverBlock = blockFor('.chr-tab[data-edge="bottom"]:hover,');
    expect(hoverBlock).toContain(
      "height: calc(var(--chr-tab-depth, 30px) + var(--chr-hover-lift, 3px));",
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

  it("uses the shared thematic color for mnemonic underlines", () => {
    expect(blockFor(".chr-tab-mnemonic {")).toContain(
      "var(--shuttle-color-thematic, var(--shuttle-color-accent, #2962ff))",
    );
  });

  it("resets the open drawer's transform explicitly (not a per-axis translate(0) relying on the full-replace coincidence)", () => {
    const openDrawerBlock = blockFor('.chr-rail[data-mode="strip"][data-open="true"] .chr-drawer {');
    expect(openDrawerBlock).toContain("transform: none;");
    expect(openDrawerBlock).not.toContain("translateX(0)");
    expect(openDrawerBlock).not.toContain("translateY(0)");
  });

  it("hoists the side-rail's 30%/0.3 default offset into one token, referenced everywhere it recurs", () => {
    expect(css).toContain("--chr-rail-offset-default: 0.3;");
    // Not a literal "30%" or ", 0.3)" left anywhere — every use routes through
    // the one custom property instead of repeating the number.
    expect(css).not.toMatch(/top:\s*30%/);
    expect(css).not.toMatch(/var\(--chr-rail-offset,\s*0\.3\)/);
    const leftRail = blockFor('.chr-rail[data-edge="left"] {');
    expect(leftRail).toContain("var(--chr-rail-offset-default)");
    expect(css).toContain(
      "max-height: calc(100cqh * (1 - var(--chr-rail-offset, var(--chr-rail-offset-default))));",
    );
  });

  it("keeps every var(--chr-*, fallback) fallback in lockstep with its :root definition", () => {
    // A scope missing a --chr-* token silently falls back to whatever CSS
    // literal the property was written with — if that literal ever drifts
    // from the :root default, the fallback path renders a DIFFERENT chrome
    // than the documented one, with no error. This asserts they never drift.
    const globalCss = readFileSync(join(cssDir, "..", "styles", "global.css"), "utf8");
    const rootBlockStart = globalCss.indexOf(":root {");
    const rootBlockEnd = globalCss.indexOf("\n}", rootBlockStart);
    const rootBlock = globalCss.slice(rootBlockStart, rootBlockEnd);

    const rootTokens = new Map<string, string>();
    for (const match of rootBlock.matchAll(/(--chr-[a-zA-Z-]+):\s*([^;]+);/g)) {
      rootTokens.set(match[1], match[2].trim());
    }
    // Sanity: the fixture actually found chrome tokens, so this test can't
    // silently pass on an empty map if the :root block ever moves/renames.
    expect(rootTokens.size).toBeGreaterThan(0);

    const disagreements: string[] = [];
    for (const match of css.matchAll(/var\((--chr-[a-zA-Z-]+),\s*([^),]+)\)/g)) {
      const [, token, fallback] = match;
      const rootValue = rootTokens.get(token);
      // Instance-set properties (--chr-rail-offset, --chr-icon-scale, and the
      // hoisted --chr-rail-offset-default) have no :root counterpart by design
      // — they're written inline per-consumer/per-instance, not part of the
      // ambient contract, so they're exempt from this check.
      if (rootValue === undefined) continue;
      if (rootValue !== fallback.trim()) {
        disagreements.push(`${token}: fallback "${fallback.trim()}" vs :root "${rootValue}"`);
      }
    }
    expect(disagreements).toEqual([]);
  });
});
