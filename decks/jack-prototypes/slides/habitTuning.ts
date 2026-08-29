// One light, every meaningful property continuous.
//
// The first cut of this deck offered four fixed treatments and a pick. That is
// the wrong shape for an unresolved decision: the operator does not want to
// choose between four opinions, he wants to dial until something feels right.
// So there is exactly ONE light here, driven entirely by the numbers below, and
// the named treatments survive only as PRESETS — points in this space you can
// jump to and then move away from.
//
// Three things stayed discrete, and each is a genuine either/or rather than a
// magnitude (see the choices below `Tuning`): where the unlit fill comes from,
// which pair of tokens the edge shading anchors to, and which way it is lit.
// Those are the mechanisms the diagnosis is about — making them sliders would
// blur the very distinction the deck exists to show.

import type { DensityKey } from "./habitPattern";
import { habitGrid, LENS_CELL_PX, type LensKey } from "./habitPattern";

/** Where an unlit cell's fill comes from.
 *
 *  `paper±ΔL` derives it from `--paper` by a signed lightness offset, so the
 *  offset is the SAME in both themes and the cell sits on the same side of the
 *  sheet in both. `--rule` is what the shipped panel does: name a token, and
 *  inherit whatever side of the paper that token happens to fall on — which is
 *  below it in light theme and above it in dark. That is the whole Minesweeper
 *  bug, available as a switch. */
export const UNLIT_FILLS = ["paper±ΔL", "--rule"] as const;
export type UnlitFill = (typeof UNLIT_FILLS)[number];

/** Which pair of tokens the edge shading anchors to.
 *
 *  `stable` shades off `--hl-down` / `--hl-up`, a two-line vocabulary that names
 *  which token is the dark end in each theme — so "down is dark" holds in both.
 *  `literal` names `--ink` and `--paper` directly, which is what the shipped
 *  panel does; because those two swap ends of the lightness scale between
 *  themes, the lighting direction silently inverts with them. */
export const EDGE_ANCHORS = ["stable", "literal"] as const;
export type EdgeAnchor = (typeof EDGE_ANCHORS)[number];

/** `above` puts the light on the top edge and the shadow on the bottom: convex,
 *  the cell stands proud. `below` inverts it: concave, the cell is cut in.
 *  `none` removes edge shading entirely. */
export const EDGE_DIRECTIONS = ["above", "below", "none"] as const;
export type EdgeDirection = (typeof EDGE_DIRECTIONS)[number];

/** `parametric` is the light every slider below drives. `shipped` renders the
 *  current habit.css rule-for-rule and ignores the sliders — the control has to
 *  stay the control, so it is never a reconstruction. */
export const LIGHT_MODES = ["parametric", "shipped"] as const;
export type LightMode = (typeof LIGHT_MODES)[number];

/** Which material carries the state — a genuine either/or, so it is a switch
 *  rather than a dial.
 *
 *  `face` is what every treatment before `console` did: the whole cap swaps
 *  from paper to accent, so a month is two materials interleaved and the
 *  negative space starts competing for figure. `backlit` keeps ONE cap in both
 *  states and puts a lamp behind it, so the wall is a single rack of buttons
 *  with some lights on. That is the difference the deck now exists to show, and
 *  it is not a magnitude of anything. */
export const LAMP_MODES = ["face", "backlit"] as const;
export type LampMode = (typeof LAMP_MODES)[number];

/** The lens spans the app can draw. Discrete because the app's lens is: there
 *  is no 200-day window in Jack, so a continuous span would be a fiction. Cell
 *  size, which IS continuous here, is the axis that matters for judging. */
export const SPAN_KEYS = ["day", "week", "month", "year"] as const;
export type SpanKey = (typeof SPAN_KEYS)[number];

export type Tuning = {
  /** Cell edge in px. Continuous, replacing the app's four fixed lens sizes —
   *  dial 132 down to 13 and watch a treatment survive or turn to mush. */
  cellPx: number;
  /** Gap as a fraction of the cell. The app hardcodes 1/7. */
  gapRatio: number;
  /** Corner radius as a fraction of the cell. */
  radiusRatio: number;
  /** Skirt depth (the hard, zero-blur key height) as a fraction of the cell. */
  skirtRatio: number;
  /** Ceiling on the skirt in px, so a 132px key does not grow a 12px wall. */
  skirtMaxPx: number;
  /** Press travel as a multiple of the skirt depth. 1 bottoms the key out. */
  travelRatio: number;

  /** THE control. Signed lightness offset of the unlit fill from `--paper`,
   *  crossing zero. Negative is a tile lying on the sheet (Minesweeper),
   *  positive is an opening in it, zero is flush. */
  unlitDeltaL: number;
  /** Strength of the `--rule` mouth ruled around an unlit cell. */
  mouthAlpha: number;
  /** Rim / mouth width as a fraction of the cell. */
  rimRatio: number;

  /** Strength of the shaded (dark) edge. */
  edgeStrength: number;
  /** Strength of the lit (light) edge. Weak in light theme by necessity —
   *  nothing in Jack's palette is lighter than `--paper`. */
  sheenAlpha: number;
  /** Edge wall thickness as a fraction of the cell. */
  edgeRatio: number;

  /** Signed lightness offset of the lit face from `--accent`. */
  litDeltaL: number;
  /** Chroma multiplier on the lit face. 0 desaturates it to gray. */
  litChroma: number;
  /** How far the lit rim is pulled toward the dark end, 0 = no rim. */
  litRimDelta: number;
  /** How far the lit skirt is pulled toward the dark end. */
  skirtDelta: number;
  /** Grounded bloom radius as a fraction of the cell. 0 removes it. */
  bloomRatio: number;
  /** Bloom alpha. The shipped `--accent-soft` ring is ~0.10 light / 0.18 dark. */
  bloomAlpha: number;

  /** Lens inset as a fraction of the cell — the lip of cap left around the
   *  diffuser. 0 is flush: the whole face is the diffuser and there is no lip
   *  at all, which is what a backlit button mostly looks like. */
  lensInset: number;
  /** Lightness lifted at the CENTRE of a lit lamp over its edge: the source
   *  behind the diffuser. 0 is a flat disc, which is a painted dot. */
  lampCoreDl: number;
  /** Signed lightness offset of the DEAD lamp from `--paper`. Near zero leaves
   *  a milky off diffuser; negative sinks it into the cap as a dark window. */
  lampOffDl: number;
  /** How far out the hot pool reaches before it starts falling off, as a
   *  fraction of the radius. Low is a pinpoint source, high is an even sheet. */
  lampBleed: number;
  /** THE translucency control. How opaque the lamp still is where it meets the
   *  cap. At 1 it is a solid disc with a hard edge — a lens. Low, the light
   *  dissolves into the cap it is shining through, which is what backlit
   *  means: you are seeing the material, not the lamp. */
  lampEdgeAlpha: number;
};

export type LightConfig = {
  mode: LightMode;
  lamp: LampMode;
  unlitFill: UnlitFill;
  edgeAnchor: EdgeAnchor;
  edgeDirection: EdgeDirection;
  span: SpanKey;
  density: DensityKey;
  tuning: Tuning;
};

/* ── Presets ─────────────────────────────────────────────────────────────────
   Jump-starts, not modes. Pick one, then move any slider — the preset row will
   read `custom` the moment the tuning leaves the named point, so it never
   claims to be showing something it isn't. */

export const PRESET_KEYS = [
  "console",
  "keycap",
  "blueprint",
  "socket",
  "baseline",
  "custom",
] as const;
export type PresetKey = (typeof PRESET_KEYS)[number];

type PresetBody = Omit<LightConfig, "span" | "density">;

/** The chosen direction: a flat key face over a hard zero-blur skirt. Height is
 *  stated rather than simulated, and the unlit face sits a hair below paper in
 *  BOTH themes because the offset is signed rather than inherited from a token. */
const KEYCAP: PresetBody = {
  mode: "parametric",
  lamp: "face",
  unlitFill: "paper±ΔL",
  edgeAnchor: "stable",
  edgeDirection: "above",
  tuning: {
    cellPx: 36,
    gapRatio: 0.143,
    radiusRatio: 0.125,
    skirtRatio: 0.09,
    skirtMaxPx: 8,
    travelRatio: 1,
    unlitDeltaL: -0.022,
    mouthAlpha: 0.55,
    rimRatio: 0.028,
    edgeStrength: 0.38,
    sheenAlpha: 0.3,
    edgeRatio: 0.03,
    litDeltaL: 0,
    litChroma: 1,
    litRimDelta: 0.28,
    skirtDelta: 0.42,
    bloomRatio: 0,
    bloomAlpha: 0,
    // Inert while the lamp is `face`: there is no diffuser to describe.
    lensInset: 0.04,
    lampCoreDl: 0.2,
    lampOffDl: -0.03,
    lampBleed: 0.5,
    lampEdgeAlpha: 0.2,
  },
};

/** A backlit button: one translucent cap with a source behind it.
 *
 *  Every preset above this one puts the state in the BODY — an unlit day is a
 *  pale tile and a lit day is a blue tile, so a month reads as two materials
 *  interleaved and the negative space starts competing for figure. This one
 *  keeps a single cap in both states and lights it from behind.
 *
 *  The first cut of this preset built the lamp as a lens WINDOW inset into an
 *  opaque moulding, which is a legend switch — right family, wrong object. A
 *  backlight has no window: the light comes through the material, so the lip
 *  goes to almost nothing, the diffuser goes round, and the lamp fades out
 *  translucent at its own edge instead of stopping at a rim. What is left is
 *  the falloff itself, which is the one thing none of the flat dials above
 *  could state. Every colour is still a Jack token with its lightness shifted. */
const CONSOLE: PresetBody = {
  mode: "parametric",
  lamp: "backlit",
  unlitFill: "paper±ΔL",
  edgeAnchor: "stable",
  edgeDirection: "above",
  tuning: {
    cellPx: 36,
    // The wall no longer swaps material per day, so the gap has less work to do
    // than it did when the checkerboard was live.
    gapRatio: 0.28,
    // Round. A squircle reads as a legend switch; the ask is a lamp.
    radiusRatio: 0.46,
    // Barely any height: a backlight sits in the surface, it does not stand on
    // it, and a deep skirt would put it back on a plinth.
    skirtRatio: 0.045,
    skirtMaxPx: 8,
    travelRatio: 1,
    // The cap: one material, both states, a hair under paper.
    unlitDeltaL: -0.04,
    mouthAlpha: 0.4,
    rimRatio: 0.016,
    // The lip, all but gone — enough shading to say the surface is not flat,
    // not enough to draw a chamfer.
    edgeStrength: 0.14,
    sheenAlpha: 0.28,
    edgeRatio: 0.02,
    litDeltaL: 0.08,
    litChroma: 1.05,
    // No dark rim: a rim is the edge of a lens, and there is no lens now.
    litRimDelta: 0,
    skirtDelta: 0.35,
    // Spill. The light does not stop at the cap — it washes onto the paper.
    bloomRatio: 0.24,
    bloomAlpha: 0.3,
    // Almost flush. A hairline of cap is left so the diffuser has an edge to be
    // seated in, but there is no window and no lip to speak of.
    lensInset: 0.04,
    lampCoreDl: 0.2,
    // Milky rather than dead: an off backlight is still a diffuser.
    lampOffDl: -0.03,
    // Wide enough that the light fills the cap. Tighter than this and the lamp
    // reads as a dot painted on a pale button rather than a lit surface.
    lampBleed: 0.5,
    // The whole point. At the diffuser's edge the lamp is mostly gone and the
    // cap is showing through it.
    lampEdgeAlpha: 0.2,
  },
};

/** Structure and contrast only: no skirt, no edge shading, no bloom. The unlit
 *  cell IS the paper with a ruled hairline; chunk comes from radius alone. */
const BLUEPRINT: PresetBody = {
  mode: "parametric",
  lamp: "face",
  unlitFill: "paper±ΔL",
  edgeAnchor: "stable",
  edgeDirection: "none",
  tuning: {
    ...KEYCAP.tuning,
    radiusRatio: 0.083,
    skirtRatio: 0,
    travelRatio: 0,
    unlitDeltaL: 0,
    mouthAlpha: 1,
    rimRatio: 0.038,
    edgeStrength: 0,
    sheenAlpha: 0,
    litRimDelta: 0.32,
    skirtDelta: 0,
    bloomRatio: 0,
    bloomAlpha: 0,
  },
};

/** The same body lit from below: the cell is cut into the paper rather than
 *  standing on it, and the lit face sits down in the well with no bloom. */
const SOCKET: PresetBody = {
  mode: "parametric",
  lamp: "face",
  unlitFill: "paper±ΔL",
  edgeAnchor: "stable",
  edgeDirection: "below",
  tuning: {
    ...KEYCAP.tuning,
    radiusRatio: 0.071,
    skirtRatio: 0,
    travelRatio: 0,
    unlitDeltaL: 0,
    mouthAlpha: 0.75,
    rimRatio: 0.038,
    edgeStrength: 0.4,
    sheenAlpha: 0.58,
    edgeRatio: 0.055,
    litRimDelta: 0.3,
    skirtDelta: 0,
    bloomRatio: 0,
    bloomAlpha: 0,
  },
};

/** The shipped panel. Not a reconstruction — `mode: "shipped"` renders
 *  habit.css verbatim, so the control cannot drift from what is actually in the
 *  app. The tuning it carries is only what the sliders snap back to if you
 *  switch it to parametric: the baseline's own mechanisms, both of which flip. */
const BASELINE: PresetBody = {
  mode: "shipped",
  lamp: "face",
  unlitFill: "--rule",
  edgeAnchor: "literal",
  edgeDirection: "above",
  tuning: {
    ...KEYCAP.tuning,
    radiusRatio: 0,
    skirtRatio: 0,
    travelRatio: 0,
    mouthAlpha: 0,
    edgeStrength: 0.14,
    sheenAlpha: 0.65,
    edgeRatio: 0.028,
    litRimDelta: 0.22,
    skirtDelta: 0,
    bloomRatio: 0.083,
    bloomAlpha: 0.1,
  },
};

export const PRESETS: Record<Exclude<PresetKey, "custom">, PresetBody> = {
  console: CONSOLE,
  keycap: KEYCAP,
  blueprint: BLUEPRINT,
  socket: SOCKET,
  baseline: BASELINE,
};

export const PRESET_COPY: Record<PresetKey, string> = {
  console: "matte cap that never changes state, lamp behind a lens window — light shines through",
  keycap: "flat key face over a hard zero-blur skirt — height stated, not simulated",
  blueprint: "structure only: ruled hairline, solid fill, chunk from radius",
  socket: "the same body lit from below — cut into the paper, not standing on it",
  baseline: "the shipped habit.css, rule for rule — sliders inert while it is selected",
  custom: "off-preset — every number below is yours",
};

/** Which preset a config currently sits on, or `custom` once it has moved. The
 *  span and density are the wall being judged, not the light, so they are not
 *  part of the match. */
export function matchPreset(config: LightConfig): PresetKey {
  for (const key of Object.keys(PRESETS) as (keyof typeof PRESETS)[]) {
    const preset = PRESETS[key];
    if (
      preset.mode === config.mode &&
      preset.lamp === config.lamp &&
      preset.unlitFill === config.unlitFill &&
      preset.edgeAnchor === config.edgeAnchor &&
      preset.edgeDirection === config.edgeDirection &&
      (Object.keys(preset.tuning) as (keyof Tuning)[]).every(
        (field) => preset.tuning[field] === config.tuning[field],
      )
    ) {
      return key;
    }
  }
  return "custom";
}

/** Apply a preset over a config, keeping the wall it is being judged on. */
export function applyPreset(config: LightConfig, key: PresetKey): LightConfig {
  if (key === "custom") {
    return config;
  }
  return { ...config, ...PRESETS[key], tuning: { ...PRESETS[key].tuning } };
}

export function defaultConfig(overrides: Partial<LightConfig> = {}): LightConfig {
  return {
    ...KEYCAP,
    tuning: { ...KEYCAP.tuning },
    span: "month",
    density: "dense",
    ...overrides,
  };
}

/* ── Lens equivalence ───────────────────────────────────────────────────────
   Cell size is continuous, so the app's lens is no longer a mode — it is a
   landmark. The readout says which one you are standing on. */

/** The app lens whose cell size is nearest the dialled one. */
export function nearestLens(cellPx: number): LensKey {
  return (Object.keys(LENS_CELL_PX) as LensKey[]).reduce((best, lens) =>
    Math.abs(LENS_CELL_PX[lens] - cellPx) < Math.abs(LENS_CELL_PX[best] - cellPx) ? lens : best,
  );
}

/** `13px · year · 53 × 7` — the dialled cell, the lens it lands on, and the
 *  grid the wall is actually drawing. */
export function lensEquivalence(tuning: Tuning, span: SpanKey): string {
  const grid = habitGrid(span);
  const rounded = Math.round(tuning.cellPx * 10) / 10;
  return `${rounded}px · ${nearestLens(tuning.cellPx)} · ${grid.columns} × ${grid.rows}`;
}

/** The wall's authored width in px, so a pane can say when it is squeezing. */
export function wallWidthPx(tuning: Tuning, span: SpanKey): number {
  const grid = habitGrid(span);
  const gap = Math.max(1, tuning.cellPx * tuning.gapRatio);
  return Math.round(grid.columns * tuning.cellPx + (grid.columns - 1) * gap);
}

/* ── The knob banks ─────────────────────────────────────────────────────────
   Grouped by what they control, per the settings-drawer convention. Every one
   of these is continuous because the property it drives is: there is no reason
   a skirt should be 3px or 8px rather than 5.4px, and the whole complaint about
   the last two rounds was that they were fixed opinions rather than dials. */

export type SliderDef = { key: keyof Tuning; label: string; min: number; max: number; step: number };

export const BODY_SLIDERS: SliderDef[] = [
  { key: "cellPx", label: "cell px", min: 6, max: 160, step: 1 },
  { key: "gapRatio", label: "gap ÷ cell", min: 0, max: 0.4, step: 0.005 },
  { key: "radiusRatio", label: "radius ÷ cell", min: 0, max: 0.5, step: 0.005 },
  { key: "skirtRatio", label: "skirt ÷ cell", min: 0, max: 0.3, step: 0.005 },
  { key: "skirtMaxPx", label: "skirt cap px", min: 0, max: 24, step: 0.5 },
  { key: "travelRatio", label: "travel × skirt", min: 0, max: 2, step: 0.05 },
];

export const UNLIT_SLIDERS: SliderDef[] = [
  { key: "unlitDeltaL", label: "unlit ΔL", min: -0.2, max: 0.2, step: 0.002 },
  { key: "mouthAlpha", label: "mouth strength", min: 0, max: 1, step: 0.01 },
  { key: "rimRatio", label: "rim ÷ cell", min: 0, max: 0.12, step: 0.002 },
];

export const EDGE_SLIDERS: SliderDef[] = [
  { key: "edgeStrength", label: "shade strength", min: 0, max: 0.8, step: 0.01 },
  { key: "sheenAlpha", label: "sheen strength", min: 0, max: 1, step: 0.01 },
  { key: "edgeRatio", label: "wall ÷ cell", min: 0, max: 0.14, step: 0.002 },
];

export const LIT_SLIDERS: SliderDef[] = [
  { key: "litDeltaL", label: "lit ΔL", min: -0.3, max: 0.3, step: 0.005 },
  { key: "litChroma", label: "lit chroma ×", min: 0, max: 2, step: 0.02 },
  { key: "litRimDelta", label: "lit rim → dark", min: 0, max: 1, step: 0.01 },
  { key: "skirtDelta", label: "lit skirt → dark", min: 0, max: 1, step: 0.01 },
  { key: "bloomRatio", label: "bloom ÷ cell", min: 0, max: 0.3, step: 0.005 },
  { key: "bloomAlpha", label: "bloom alpha", min: 0, max: 0.6, step: 0.01 },
];

/** The lamp behind the lens. `lens inset` at 0 collapses the whole mechanism
 *  back to a one-material cap, so the presets that came before this bank still
 *  describe themselves completely. */
export const LENS_SLIDERS: SliderDef[] = [
  { key: "lensInset", label: "lip ÷ cell", min: 0, max: 0.4, step: 0.005 },
  { key: "lampCoreDl", label: "lamp core ΔL", min: 0, max: 0.35, step: 0.005 },
  { key: "lampBleed", label: "hot pool ÷ radius", min: 0, max: 1, step: 0.02 },
  { key: "lampEdgeAlpha", label: "edge opacity", min: 0, max: 1, step: 0.01 },
  { key: "lampOffDl", label: "dead lamp ΔL", min: -0.2, max: 0.2, step: 0.002 },
];

export const ALL_SLIDERS = [
  ...BODY_SLIDERS,
  ...UNLIT_SLIDERS,
  ...EDGE_SLIDERS,
  ...LIT_SLIDERS,
  ...LENS_SLIDERS,
];

/* ── Tuning → CSS ───────────────────────────────────────────────────────────
   Percentages are emitted as complete strings rather than assembled with calc()
   inside color-mix(), which keeps every colour a plain token mix at parse time. */

const pct = (value: number) => `${Math.round(value * 1000) / 10}%`;

/** The custom properties one tuning sets on a panel. Every colour below is
 *  derived from a Jack token — `oklch(from var(--paper) …)` shifts the token's
 *  own lightness rather than naming a new colour, which is what lets the unlit
 *  offset be signed and theme-stable. */
export function lightStyle(tuning: Tuning): Record<string, string> {
  return {
    "--habit-cell": `${tuning.cellPx}px`,
    "--hl-gap": `${tuning.gapRatio}`,
    "--hl-radius": `${tuning.radiusRatio}`,
    "--hl-skirt-ratio": `${tuning.skirtRatio}`,
    "--hl-skirt-max": `${tuning.skirtMaxPx}px`,
    "--hl-travel": `${tuning.travelRatio}`,
    "--hl-unlit-dl": `${tuning.unlitDeltaL}`,
    "--hl-mouth-pct": pct(tuning.mouthAlpha),
    "--hl-rim-ratio": `${tuning.rimRatio}`,
    "--hl-edge-pct": pct(tuning.edgeStrength),
    "--hl-sheen-pct": pct(tuning.sheenAlpha),
    "--hl-edge-ratio": `${tuning.edgeRatio}`,
    "--hl-lit-dl": `${tuning.litDeltaL}`,
    "--hl-lit-cm": `${tuning.litChroma}`,
    "--hl-lit-rim-pct": pct(1 - tuning.litRimDelta),
    "--hl-lit-skirt-pct": pct(1 - tuning.skirtDelta),
    "--hl-bloom-ratio": `${tuning.bloomRatio}`,
    "--hl-bloom-pct": pct(tuning.bloomAlpha),
    "--hl-lens-ratio": `${tuning.lensInset}`,
    "--hl-lamp-core-dl": `${tuning.lampCoreDl}`,
    "--hl-lamp-off-dl": `${tuning.lampOffDl}`,
    "--hl-lamp-bleed-pct": pct(tuning.lampBleed),
    "--hl-lamp-edge-pct": pct(tuning.lampEdgeAlpha),
  };
}
