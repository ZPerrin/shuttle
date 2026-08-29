// The diagnosis, recomputed live from whatever the sliders currently say.
//
// The first cut of this deck drew the asymmetry as a static table of four
// treatments. A table you cannot move is worth much less than a readout that
// answers the control: dragging `unlit ΔL vs paper` through zero should make
// the verdict change under your hand, because that is the moment the bug
// appears and disappears.
//
// The finding it measures: dark theme reads better than light not for one
// reason but two, and the shipped panel has both.
//
//   FILL — the unlit cell is `--rule`, which is DARKER than `--paper` in light
//   theme (a gray tile lying on the sheet) and LIGHTER in dark theme (an
//   opening in it). Same CSS, opposite metaphor.
//
//   EDGE — the shading names `--paper` and `--ink` literally. In light theme
//   that is lit-from-above (convex, a key); in dark theme `--ink` is near-white
//   and `--paper` near-black, so it becomes lit-from-below (concave, a socket).
//   Same CSS, opposite metaphor again.
//
// Together: light theme accidentally renders a raised gray tile — Minesweeper —
// and dark theme accidentally renders the socket everyone actually wanted.

import type { EdgeDirection, LightConfig } from "./habitTuning";

export type ThemeKey = "light" | "dark";

export const THEME_KEYS: ThemeKey[] = ["light", "dark"];

/** The oklch lightness of each token, read straight off Jack's tokens.css and
 *  asserted against this deck's verbatim lift in the tests. Only the L channel,
 *  because only lightness decides raised-versus-cut. */
export const TOKEN_L: Record<ThemeKey, { paper: number; rule: number; accent: number; ink: number }> =
  {
    light: { paper: 0.987, rule: 0.88, accent: 0.42, ink: 0.18 },
    dark: { paper: 0.155, rule: 0.3, accent: 0.74, ink: 0.94 },
  };

/** The unlit cell's lightness minus the paper's, in one theme.
 *
 *  With `paper±ΔL` this is just the slider — the same number in both themes,
 *  which is the entire fix. With `--rule` (and in shipped mode) it is whatever
 *  side of the paper that token lands on, which differs per theme. */
export function unlitDeltaL(config: LightConfig, theme: ThemeKey): number {
  if (config.mode === "shipped" || config.unlitFill === "--rule") {
    return round(TOKEN_L[theme].rule - TOKEN_L[theme].paper);
  }
  return round(config.tuning.unlitDeltaL);
}

/** The lit face's lightness minus the paper's.
 *
 *  This one cannot be made theme-stable by any single offset: `--accent` is
 *  0.567 below paper in light theme and 0.585 above it in dark, so the lit side
 *  inverts no matter what. A lit lamp has to read through hue and chroma
 *  contrast rather than through which side of the paper it sits on. */
export function litDeltaL(config: LightConfig, theme: ThemeKey): number {
  const offset = config.mode === "shipped" ? 0 : config.tuning.litDeltaL;
  return round(TOKEN_L[theme].accent + offset - TOKEN_L[theme].paper);
}

/** Which way the cell reads as lit, in one theme.
 *
 *  A `literal` anchor inverts in dark theme because the two tokens it names swap
 *  ends of the lightness scale; a `stable` anchor does not, because the
 *  `--hl-down` / `--hl-up` vocabulary names which token is the dark end per
 *  theme. Zero shade strength means there is no direction to read. */
export function edgeDirectionIn(config: LightConfig, theme: ThemeKey): EdgeDirection {
  if (config.mode === "shipped") {
    return theme === "light" ? "above" : "below";
  }
  if (config.edgeDirection === "none" || config.tuning.edgeStrength === 0) {
    return "none";
  }
  if (config.edgeAnchor === "stable" || theme === "light") {
    return config.edgeDirection;
  }
  return config.edgeDirection === "above" ? "below" : "above";
}

/** True while the light says two different things in the two themes — either
 *  its unlit fill changes which side of the paper it sits on, or its lighting
 *  direction inverts. This is the property the chosen tuning has to hold. */
export function flipsBetweenThemes(config: LightConfig): boolean {
  const fillFlips = Math.sign(unlitDeltaL(config, "light")) !== Math.sign(unlitDeltaL(config, "dark"));
  const edgeFlips = edgeDirectionIn(config, "light") !== edgeDirectionIn(config, "dark");
  return fillFlips || edgeFlips;
}

const EDGE_COPY: Record<EdgeDirection, string> = {
  above: "lit from above · convex",
  below: "lit from below · concave",
  none: "no edge shading",
};

function round(value: number): number {
  return Number(value.toFixed(3));
}

export function signed(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "±";
  return `${sign}${Math.abs(value).toFixed(3)}`;
}

function side(value: number): string {
  return value > 0 ? "lighter than paper" : value < 0 ? "darker than paper" : "flush with paper";
}

/** Where the unlit fill comes from and which side of the paper it lands on. */
export function fillLine(config: LightConfig, theme: ThemeKey): string {
  const source = config.mode === "shipped" || config.unlitFill === "--rule" ? "--rule" : "paper±ΔL";
  const delta = unlitDeltaL(config, theme);
  return `unlit ${source} · ΔL ${signed(delta)} ${side(delta)}`;
}

/** Which way the edges are lit, and therefore whether the cell stands proud of
 *  the sheet or is cut into it. */
export function edgeLine(config: LightConfig, theme: ThemeKey): string {
  return EDGE_COPY[edgeDirectionIn(config, theme)];
}

/** The lit face against the same paper — the half of the problem no offset
 *  fixes. */
export function litLine(config: LightConfig, theme: ThemeKey): string {
  const delta = litDeltaL(config, theme);
  return `lit accent · ΔL ${signed(delta)} ${side(delta)}`;
}

/** The one-line verdict a pane prints under its specimen. */
export function verdictLine(config: LightConfig): string {
  return flipsBetweenThemes(config) ? "flips between themes" : "holds in both themes";
}
