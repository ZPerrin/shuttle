/**
 * Guilloché rosette engine. A plate is hundreds of near-transparent strokes:
 * a fine sine-modulated ring mesh (the woven ground), an epitrochoid feature
 * band (the rosette itself), and a thin accent ring. Deterministic in
 * (seed, params) so the same plate number always reprints the same engraving.
 */
import { mulberry32, randomInt, randomRange } from "./rng";

export type Point = { x: number; y: number };

export type RosetteParams = {
  /** Wheel ratio r/R of the epitrochoid band, in (0, 1). */
  ratio: number;
  /** Modulation depth of the ground mesh, in [0, 1]. */
  amplitude: number;
};

export type RosetteStroke = {
  d: string;
  color: "ink" | "accent" | "gold";
  opacity: number;
  width: number;
};

export function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    [x, y] = [y, x % y];
  }
  return x;
}

/** Full revolutions of θ before an integer-wheeled epitrochoid closes. */
export function epitrochoidClosureTurns(R: number, r: number): number {
  return Math.round(r) / gcd(R, r);
}

/**
 * Epitrochoid: a point at distance d from the center of a wheel of radius r
 * rolling around a fixed wheel of radius R. `samples` segments; the returned
 * polyline has samples + 1 points and, for integer wheels, closes exactly.
 */
export function epitrochoidPoints(
  R: number,
  r: number,
  d: number,
  samples: number,
  phase = 0,
  scale = 1,
): Point[] {
  const turns = epitrochoidClosureTurns(R, r);
  const total = Math.PI * 2 * turns;
  const points: Point[] = [];
  for (let i = 0; i <= samples; i += 1) {
    const theta = (total * i) / samples;
    const k = (R + r) / r;
    points.push({
      x: scale * ((R + r) * Math.cos(theta + phase) - d * Math.cos(k * theta + phase)),
      y: scale * ((R + r) * Math.sin(theta + phase) - d * Math.sin(k * theta + phase)),
    });
  }
  return points;
}

/**
 * A ring whose radius breathes with two sine harmonics:
 * r(θ) = base + a1·sin(n1·θ + p1) + a2·sin(n2·θ + p2). Always closed.
 */
export function modulatedRingPoints(
  base: number,
  a1: number,
  n1: number,
  p1: number,
  a2: number,
  n2: number,
  p2: number,
  samples: number,
): Point[] {
  const points: Point[] = [];
  for (let i = 0; i <= samples; i += 1) {
    const theta = (Math.PI * 2 * i) / samples;
    const radius = base + a1 * Math.sin(n1 * theta + p1) + a2 * Math.sin(n2 * theta + p2);
    points.push({ x: radius * Math.cos(theta), y: radius * Math.sin(theta) });
  }
  return points;
}

/** Polyline → SVG path data, closed with Z. Coordinates kept to 2 decimals. */
export function pathFromPoints(points: Point[]): string {
  let d = "";
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i];
    d += `${i === 0 ? "M" : "L"}${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
  }
  return `${d}Z`;
}

/** The plate fits inside this radius; the scene sizes its viewBox from it. */
export const ROSETTE_RADIUS = 250;

const MESH_RINGS = 132;
const MESH_SAMPLES = 240;
const BAND_STROKES = 56;
const ACCENT_STROKES = 22;

/**
 * Build the full engraving. Roughly 210 strokes; ink density comes from
 * near-transparent overlap, exactly like intaglio linework.
 */
export function buildRosette(seed: number, params: RosetteParams): RosetteStroke[] {
  const rng = mulberry32(seed);
  const strokes: RosetteStroke[] = [];

  // --- the woven ground: fine rings with slowly drifting phases -----------
  const n1 = randomInt(rng, 5, 9);
  const n2 = n1 + randomInt(rng, 3, 7);
  const phaseDrift1 = randomRange(rng, 0.035, 0.075);
  const phaseDrift2 = -randomRange(rng, 0.02, 0.055);
  const basePhase1 = randomRange(rng, 0, Math.PI * 2);
  const basePhase2 = randomRange(rng, 0, Math.PI * 2);
  const meshInner = 58;
  const meshOuter = ROSETTE_RADIUS - 26;
  const depth = 4 + params.amplitude * 12;

  for (let i = 0; i < MESH_RINGS; i += 1) {
    const t = i / (MESH_RINGS - 1);
    // Ease the ring spacing so density gathers toward the center and rim.
    const eased = t + 0.16 * Math.sin(Math.PI * 2 * t);
    const base = meshInner + (meshOuter - meshInner) * eased;
    const swell = 0.55 + 0.45 * Math.sin(Math.PI * t); // deepest mid-field
    const points = modulatedRingPoints(
      base,
      depth * swell,
      n1,
      basePhase1 + i * phaseDrift1,
      depth * 0.45 * swell,
      n2,
      basePhase2 + i * phaseDrift2,
      MESH_SAMPLES,
    );
    strokes.push({ d: pathFromPoints(points), color: "ink", opacity: 0.16, width: 0.5 });
  }

  // --- the feature band: an epitrochoid rosette, phase-fanned -------------
  const R = randomInt(rng, 7, 12);
  const r = Math.max(2, Math.round(R * Math.min(0.92, Math.max(0.15, params.ratio))));
  const dPen = randomRange(rng, 0.55, 0.95) * r;
  const reach = R + r + dPen;
  const bandScale = (ROSETTE_RADIUS * randomRange(rng, 0.56, 0.66)) / reach;
  const fan = (Math.PI * 2) / BAND_STROKES;
  const shrink = randomRange(rng, 0.9955, 0.9985);
  // Enough samples per revolution that the fastest wiggle stays smooth.
  const bandSamples = Math.min(1600, epitrochoidClosureTurns(R, r) * 200);

  for (let i = 0; i < BAND_STROKES; i += 1) {
    const points = epitrochoidPoints(
      R,
      r,
      dPen,
      bandSamples,
      i * fan * randomRange(rng, 0.94, 1.06),
      bandScale * shrink ** i,
    );
    strokes.push({
      d: pathFromPoints(points),
      color: i % 9 === 4 ? "gold" : "ink",
      opacity: i % 9 === 4 ? 0.34 : 0.22,
      width: 0.55,
    });
  }

  // --- the accent ring: a carmine thread near the rim ---------------------
  const accentBase = ROSETTE_RADIUS - 14;
  const accentN = randomInt(rng, 18, 30);
  const accentPhase = randomRange(rng, 0, Math.PI * 2);
  for (let i = 0; i < ACCENT_STROKES; i += 1) {
    const points = modulatedRingPoints(
      accentBase - i * 0.42,
      3.2 + params.amplitude * 2.4,
      accentN,
      accentPhase + i * 0.09,
      1.1,
      7,
      accentPhase * 0.5 - i * 0.05,
      MESH_SAMPLES,
    );
    strokes.push({ d: pathFromPoints(points), color: "accent", opacity: 0.3, width: 0.45 });
  }

  return strokes;
}
