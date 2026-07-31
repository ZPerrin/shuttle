// The diagnosis, as data rather than as an opinion in a comment.
//
// Dark theme reads better than light theme today, and it is worth being precise
// about why, because any treatment that ignores the reason will fail in light
// theme again. There are two independent flips, and the shipped baseline suffers
// both:
//
//   FILL — the unlit cell is `--rule`. In light theme `--rule` is DARKER than
//   `--paper`, so the cell is a gray tile lying on the sheet. In dark theme it
//   is LIGHTER than `--paper`, so the same rule reads as an opening in the
//   sheet. Same CSS, opposite metaphor.
//
//   EDGE — the baseline shades its edges with literal `--paper` on top and
//   literal `--ink` on the bottom. In light theme that is lit-from-above
//   (convex, a key). In dark theme `--ink` is near-white and `--paper` is
//   near-black, so it becomes lit-from-below (concave, a socket). Same CSS,
//   opposite metaphor, again.
//
// Together they explain the whole complaint: light theme accidentally renders a
// raised gray tile — Minesweeper — and dark theme accidentally renders the
// socket everyone actually wants.

import type { TreatmentKey } from "./HabitPanel";

export type ThemeKey = "light" | "dark";

/** The oklch lightness of each token, read straight off Jack's tokens.css.
 *  Only the L channel, because only lightness decides raised-versus-cut. */
export const TOKEN_L: Record<ThemeKey, Record<string, number>> = {
  light: { paper: 0.987, "paper-2": 0.965, rule: 0.88, accent: 0.42, ink: 0.18 },
  dark: { paper: 0.155, "paper-2": 0.195, rule: 0.3, accent: 0.74, ink: 0.94 },
};

/** What each treatment fills an UNLIT cell with. */
export const UNLIT_FILL: Record<TreatmentKey, string> = {
  baseline: "rule",
  blueprint: "paper",
  socket: "paper",
  keycap: "paper-2",
};

/** How each treatment shades the cell's edges.
 *  `above` — top edge lighter than bottom: convex, the cell stands proud.
 *  `below` — top edge darker than bottom: concave, the cell is cut in.
 *  `none`  — no edge shading at all; the read comes from fill and rim only. */
export type EdgeLighting = "above" | "below" | "none";

/** Declared per theme, because for the baseline it genuinely differs: its
 *  shadows name `--paper` and `--ink` literally, and those two tokens swap ends
 *  of the lightness scale between themes. Every other treatment here shades off
 *  the deck's `--hl-down` / `--hl-up` pair, which is defined to keep "down is
 *  dark" true in both, so its row is the same twice — which is the point. */
export const EDGE_LIGHTING: Record<TreatmentKey, Record<ThemeKey, EdgeLighting>> = {
  baseline: { light: "above", dark: "below" },
  blueprint: { light: "none", dark: "none" },
  socket: { light: "below", dark: "below" },
  keycap: { light: "above", dark: "above" },
};

/** The unlit cell's lightness minus the paper's. Negative is darker than the
 *  sheet (a tile lying on it), positive is lighter (an opening in it), zero is
 *  flush — nothing to mistake for either. */
export function unlitDelta(treatment: TreatmentKey, theme: ThemeKey): number {
  const scale = TOKEN_L[theme];
  return Number((scale[UNLIT_FILL[treatment]] - scale.paper).toFixed(3));
}

/** True when a treatment says two different things in the two themes — either
 *  its unlit fill changes which side of the paper it sits on, or its lighting
 *  direction inverts. This is the property the next round has to hold. */
export function flipsBetweenThemes(treatment: TreatmentKey): boolean {
  const fillFlips = Math.sign(unlitDelta(treatment, "light")) !== Math.sign(unlitDelta(treatment, "dark"));
  const edgeFlips = EDGE_LIGHTING[treatment].light !== EDGE_LIGHTING[treatment].dark;
  return fillFlips || edgeFlips;
}

const EDGE_COPY: Record<EdgeLighting, string> = {
  above: "lit from above · convex",
  below: "lit from below · concave",
  none: "no edge shading",
};

/** First readout line under a specimen strip: what the unlit cell is filled
 *  with and which side of the paper that lands on. */
export function fillLine(treatment: TreatmentKey, theme: ThemeKey): string {
  const delta = unlitDelta(treatment, theme);
  const sign = delta > 0 ? "+" : delta < 0 ? "−" : "±";
  const reads = delta > 0 ? "lighter than paper" : delta < 0 ? "darker than paper" : "flush with paper";

  return `fill --${UNLIT_FILL[treatment]} · ΔL ${sign}${Math.abs(delta).toFixed(3)} ${reads}`;
}

/** Second readout line: which way the cell's edges are lit, and therefore
 *  whether it stands proud of the sheet or is cut into it. */
export function edgeLine(treatment: TreatmentKey, theme: ThemeKey): string {
  return EDGE_COPY[EDGE_LIGHTING[treatment][theme]];
}

/** Both readout lines as one string, in the app's datum voice. */
export function diagnosisLine(treatment: TreatmentKey, theme: ThemeKey): string {
  return `${fillLine(treatment, theme)} · ${edgeLine(treatment, theme)}`;
}
