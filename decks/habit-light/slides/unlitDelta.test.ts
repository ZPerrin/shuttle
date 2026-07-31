import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TREATMENT_KEYS } from "./HabitPanel";
import {
  diagnosisLine,
  EDGE_LIGHTING,
  flipsBetweenThemes,
  TOKEN_L,
  UNLIT_FILL,
  unlitDelta,
} from "./unlitDelta";

const tokens = readFileSync(path.join(__dirname, "habitTokens.css"), "utf8");
const treatments = readFileSync(path.join(__dirname, "habitTreatments.css"), "utf8");

function blockFor(css: string, selector: string): string {
  const start = css.indexOf(selector);
  expect(start, `${selector} is missing`).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf("}", start));
}

describe("the light/dark asymmetry", () => {
  it("reads its lightness values off the deck's own verbatim token lift", () => {
    // If the token block is ever re-lifted with different numbers, the
    // diagnosis must move with it rather than quietly describing old colours.
    for (const [theme, scale] of Object.entries(TOKEN_L)) {
      const block =
        theme === "light" ? blockFor(tokens, ".hl-theme {") : blockFor(tokens, '.hl-theme[data-theme="dark"] {');

      for (const [token, lightness] of Object.entries(scale)) {
        expect(block).toContain(`--${token}: oklch(${lightness}`);
      }
    }
  });

  it("shows the shipped baseline saying opposite things in the two themes", () => {
    // The whole complaint, in two numbers: the unlit cell is darker than the
    // sheet in light theme (a tile lying on it) and lighter in dark theme (an
    // opening in it).
    expect(unlitDelta("baseline", "light")).toBeLessThan(0);
    expect(unlitDelta("baseline", "dark")).toBeGreaterThan(0);
    // And its edge lighting inverts too, because its shadows name --paper and
    // --ink literally and those swap ends of the scale between themes.
    expect(EDGE_LIGHTING.baseline.light).toBe("above");
    expect(EDGE_LIGHTING.baseline.dark).toBe("below");
    expect(flipsBetweenThemes("baseline")).toBe(true);
  });

  it("holds every candidate to a metaphor that survives a theme flip", () => {
    for (const treatment of TREATMENT_KEYS) {
      if (treatment === "baseline") {
        continue;
      }
      expect(EDGE_LIGHTING[treatment].light, `${treatment} edge lighting`).toBe(
        EDGE_LIGHTING[treatment].dark,
      );
    }

    // Blueprint and Socket both fill unlit with the paper itself, so there is
    // no gray tile to misread in either theme — the direct answer to
    // Minesweeper.
    expect(unlitDelta("blueprint", "light")).toBe(0);
    expect(unlitDelta("blueprint", "dark")).toBe(0);
    expect(unlitDelta("socket", "light")).toBe(0);
    expect(unlitDelta("socket", "dark")).toBe(0);

    // Keycap is the honest exception and the slide says so: its --paper-2 face
    // does change which side of the paper it sits on, but the read is carried
    // by a skirt that stays convex in both themes.
    expect(flipsBetweenThemes("keycap")).toBe(true);
    expect(EDGE_LIGHTING.keycap.light).toBe(EDGE_LIGHTING.keycap.dark);
  });

  it("keeps each treatment's declared unlit fill in step with its CSS", () => {
    const declared: Record<string, string> = {
      baseline: "background: var(--rule);",
      blueprint: "background: var(--paper);",
      socket: "background: var(--paper);",
      keycap: "background: var(--paper-2);",
    };

    for (const treatment of TREATMENT_KEYS) {
      const block = blockFor(treatments, `.hl-light[data-treatment="${treatment}"] {`);
      expect(block, `${treatment} unlit fill`).toContain(declared[treatment]);
      expect(declared[treatment]).toContain(`--${UNLIT_FILL[treatment]})`);
    }
  });

  it("bans gradients and stray colours from every treatment", () => {
    // Jack has no gradient anywhere in the app, and importing one is the
    // stated reason the last two rounds read as a foreign design language.
    expect(treatments).not.toMatch(/-gradient\(/);
    // Every colour is a token or a mix of tokens — no hex, no rgb(), no bare
    // oklch() literal anywhere in the treatment sheet.
    expect(treatments).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(treatments).not.toMatch(/\brgba?\(/);
    expect(treatments).not.toMatch(/\boklch\(/);
  });

  it("prints a readout that names the fill, the delta and the lighting", () => {
    expect(diagnosisLine("baseline", "light")).toBe(
      "fill --rule · ΔL −0.107 darker than paper · lit from above · convex",
    );
    expect(diagnosisLine("baseline", "dark")).toBe(
      "fill --rule · ΔL +0.145 lighter than paper · lit from below · concave",
    );
    expect(diagnosisLine("socket", "light")).toBe(
      "fill --paper · ΔL ±0.000 flush with paper · lit from below · concave",
    );
  });
});
