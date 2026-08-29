import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  edgeDirectionIn,
  flipsBetweenThemes,
  litDeltaL,
  TOKEN_L,
  unlitDeltaL,
} from "./habitDiagnosis";
import {
  ALL_SLIDERS,
  applyPreset,
  defaultConfig,
  lensEquivalence,
  lightStyle,
  matchPreset,
  nearestLens,
  PRESET_KEYS,
  PRESETS,
  wallWidthPx,
  type LightConfig,
  type Tuning,
} from "./habitTuning";

const treatments = readFileSync(path.join(__dirname, "habitTreatments.css"), "utf8");
/** The sheet with its commentary removed — the rules the browser actually sees. */
const rules = treatments.replace(/\/\*[\s\S]*?\*\//g, "");
const tokens = readFileSync(path.join(__dirname, "habitTokens.css"), "utf8");

function blockFor(css: string, selector: string): string {
  const start = css.indexOf(selector);
  expect(start, `${selector} is missing`).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf("}", start));
}

describe("the parameter space", () => {
  it("routes every slider to a custom property the stylesheet actually reads", () => {
    const style = lightStyle(defaultConfig().tuning);
    // No dial may be inert: each one has to land on a property, and each
    // property has to be consumed somewhere in the sheet.
    expect(Object.keys(style)).toHaveLength(ALL_SLIDERS.length);
    for (const property of Object.keys(style)) {
      expect(treatments, `${property} is set but never read`).toContain(`var(${property}`);
    }
  });

  it("emits percentages as complete strings, never as calc() inside color-mix", () => {
    const style = lightStyle({ ...defaultConfig().tuning, edgeStrength: 0.375, bloomAlpha: 0.1 });
    expect(style["--hl-edge-pct"]).toBe("37.5%");
    expect(style["--hl-bloom-pct"]).toBe("10%");
    expect(treatments).not.toMatch(/color-mix\([^)]*calc\(/);
  });

  it("reports which preset a config is on, and stops claiming one once it moves", () => {
    for (const key of PRESET_KEYS) {
      if (key === "custom") {
        continue;
      }
      const config = applyPreset(defaultConfig(), key);
      expect(matchPreset(config)).toBe(key);
    }

    const drifted = applyPreset(defaultConfig(), "keycap");
    expect(matchPreset({ ...drifted, tuning: { ...drifted.tuning, skirtRatio: 0.111 } })).toBe(
      "custom",
    );
    // The wall under test is not the light, so span and density never change
    // which preset a config reads as.
    expect(matchPreset({ ...drifted, span: "year", density: "sparse" })).toBe("keycap");
  });

  it("keeps the baseline preset pinned to the unmodified shipped block", () => {
    // The control must never become a reconstruction: selecting it puts the
    // panel in shipped mode, where no slider reaches the light at all.
    expect(PRESETS.baseline.mode).toBe("shipped");
    expect(blockFor(treatments, '.hl-light[data-mode="shipped"] {')).toContain(
      "background: var(--rule);",
    );
    expect(blockFor(treatments, '.hl-light[data-mode="shipped"].is-lit {')).toContain(
      "var(--accent-soft)",
    );
  });

  it("names the app lens a dialled cell size lands on", () => {
    expect(nearestLens(132)).toBe("day");
    expect(nearestLens(52)).toBe("week");
    expect(nearestLens(36)).toBe("month");
    expect(nearestLens(13)).toBe("year");
    // Continuous in between — the nearest landmark, not a snap.
    expect(nearestLens(20)).toBe("year");
    expect(nearestLens(42)).toBe("month");

    const config = defaultConfig({ span: "year" });
    expect(lensEquivalence({ ...config.tuning, cellPx: 13 }, "year")).toBe("13px · year · 53 × 7");
    expect(lensEquivalence({ ...config.tuning, cellPx: 36 }, "month")).toBe("36px · month · 10 × 3");
  });

  it("computes the authored wall width the pane has to clear for real scale", () => {
    const tuning: Tuning = { ...defaultConfig().tuning, cellPx: 13, gapRatio: 0.143 };
    // 53 columns of 13px plus 52 gaps of ~1.86px — the number a pane must beat
    // before the readout stops reporting a squeeze.
    expect(wallWidthPx(tuning, "year")).toBe(786);
    expect(wallWidthPx({ ...tuning, cellPx: 132 }, "day")).toBe(132);
  });
});

describe("the live diagnosis", () => {
  it("reads its lightness values off the deck's own verbatim token lift", () => {
    for (const [theme, scale] of Object.entries(TOKEN_L)) {
      const block =
        theme === "light"
          ? blockFor(tokens, ".hl-theme {")
          : blockFor(tokens, '.hl-theme[data-theme="dark"] {');
      for (const [token, lightness] of Object.entries(scale)) {
        expect(block).toContain(`--${token}: oklch(${lightness}`);
      }
    }
  });

  it("answers the unlit slider — the same offset in both themes, crossing zero", () => {
    const config = applyPreset(defaultConfig(), "keycap");
    const at = (value: number): LightConfig => ({
      ...config,
      tuning: { ...config.tuning, unlitDeltaL: value },
    });

    expect(unlitDeltaL(at(-0.06), "light")).toBe(-0.06);
    expect(unlitDeltaL(at(-0.06), "dark")).toBe(-0.06);
    expect(unlitDeltaL(at(0.06), "light")).toBe(0.06);
    // Crossing zero never splits the themes, which is the entire fix.
    expect(flipsBetweenThemes(at(-0.06))).toBe(false);
    expect(flipsBetweenThemes(at(0))).toBe(false);
    expect(flipsBetweenThemes(at(0.06))).toBe(false);
  });

  it("shows --rule as the fill that cannot be theme-stable", () => {
    const config: LightConfig = { ...applyPreset(defaultConfig(), "keycap"), unlitFill: "--rule" };
    expect(unlitDeltaL(config, "light")).toBe(-0.107);
    expect(unlitDeltaL(config, "dark")).toBe(0.145);
    expect(flipsBetweenThemes(config)).toBe(true);
  });

  it("inverts the lighting in dark theme only while the anchor is literal", () => {
    const stable = applyPreset(defaultConfig(), "keycap");
    expect(edgeDirectionIn(stable, "light")).toBe("above");
    expect(edgeDirectionIn(stable, "dark")).toBe("above");

    const literal: LightConfig = { ...stable, edgeAnchor: "literal" };
    expect(edgeDirectionIn(literal, "light")).toBe("above");
    expect(edgeDirectionIn(literal, "dark")).toBe("below");
    expect(flipsBetweenThemes(literal)).toBe(true);

    // Zero shade strength means there is no direction to read at all.
    expect(
      edgeDirectionIn({ ...literal, tuning: { ...literal.tuning, edgeStrength: 0 } }, "dark"),
    ).toBe("none");
  });

  it("keeps the chosen keycap tuning holding across a theme flip", () => {
    const keycap = applyPreset(defaultConfig(), "keycap");
    expect(unlitDeltaL(keycap, "light")).toBe(-0.022);
    expect(unlitDeltaL(keycap, "dark")).toBe(-0.022);
    expect(edgeDirectionIn(keycap, "light")).toBe(edgeDirectionIn(keycap, "dark"));
    expect(flipsBetweenThemes(keycap)).toBe(false);
  });

  it("catches the shipped baseline failing both ways at once", () => {
    const baseline = applyPreset(defaultConfig(), "baseline");
    expect(unlitDeltaL(baseline, "light")).toBeLessThan(0);
    expect(unlitDeltaL(baseline, "dark")).toBeGreaterThan(0);
    expect(edgeDirectionIn(baseline, "light")).toBe("above");
    expect(edgeDirectionIn(baseline, "dark")).toBe("below");
    expect(flipsBetweenThemes(baseline)).toBe(true);
  });

  it("states the one inversion no slider can fix", () => {
    // --accent is 0.567 below paper in light and 0.585 above it in dark, so the
    // lit face crosses the paper whatever the offset. Only an offset large
    // enough to wash the lamp out would square it, which is not a fix.
    const config = applyPreset(defaultConfig(), "keycap");
    expect(litDeltaL(config, "light")).toBe(-0.567);
    expect(litDeltaL(config, "dark")).toBe(0.585);
    for (const litDelta of [-0.3, 0, 0.3]) {
      const at = { ...config, tuning: { ...config.tuning, litDeltaL: litDelta } };
      expect(Math.sign(litDeltaL(at, "light"))).toBe(-1);
      expect(Math.sign(litDeltaL(at, "dark"))).toBe(1);
    }
  });
});

describe("the stylesheet's contract", () => {
  it("keeps stray colours out of the light, and gradients to the lamp alone", () => {
    // The blanket gradient ban was the right rule while every treatment was a
    // flat plateau, and it is still the rule for the cap. The lamp is the one
    // exemption and it is a mechanism, not a finish: light behind a diffuser IS
    // a falloff, and no arrangement of hard-edged dials can state one. So the
    // check narrows rather than lifts — every gradient in the sheet has to be
    // inside the lens block, and its stops still have to be tokens.
    for (const match of rules.match(/[a-z-]*gradient\([^;]*/g) ?? []) {
      expect(match, `${match} is not a lamp`).toMatch(/^radial-gradient\(\s*circle at/);
      const stops = match.match(/var\(--[a-z-]+\)/g) ?? [];
      expect(stops.length, `${match} has no token stops`).toBeGreaterThan(0);
      for (const stop of stops) {
        expect(stop, `${stop} is not one of the sheet's derived colours`).toMatch(/^var\(--hl-/);
      }
    }
    expect(treatments).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(treatments).not.toMatch(/\brgba?\(/);
    // Every colour is a token, a mix of tokens, or a token with its own
    // lightness shifted — `oklch(from var(--token) …)`. A bare oklch() literal
    // would be an invented colour, and there are none. Comments are stripped
    // first: this file explains the mechanism in prose, and prose is not CSS.
    for (const match of rules.match(/oklch\([^)]*/g) ?? []) {
      expect(match, `${match} is not derived from a token`).toMatch(/^oklch\(\s*from var\(--/);
    }
  });

  it("derives every geometry from the cell, so no size is hardcoded to one scale", () => {
    const light = blockFor(treatments, ".hl-light {");
    for (const property of ["--hl-skirt", "--hl-rim-w", "--hl-edge-w", "--hl-bloom-w"]) {
      expect(light).toContain(`${property}: `);
    }
    expect(light).toContain("calc(var(--habit-cell) * var(--hl-skirt-ratio))");
    expect(light).toContain("calc(var(--habit-cell) * var(--hl-rim-ratio))");
  });
});
