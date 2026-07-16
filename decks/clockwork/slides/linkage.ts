/**
 * Four-bar linkage position analysis.
 *
 * The mechanism is solved exactly: the crank places joint B, and joint C is a
 * circle–circle intersection between the coupler (about B) and the rocker
 * (about the fixed pivot D). Grashof's condition classifies which links can
 * fully rotate.
 */

import { TAU, type Vec2 } from "./gears";

export type FourBar = {
  /** Fixed crank pivot. */
  groundA: Vec2;
  /** Fixed rocker pivot. */
  groundD: Vec2;
  /** Crank length |AB|. */
  crank: number;
  /** Coupler length |BC|. */
  coupler: number;
  /** Rocker length |CD|. */
  rocker: number;
};

export type CouplerOffset = {
  /** Fraction along B→C where the tracing point's foot sits. */
  along: number;
  /** Signed perpendicular distance from the coupler bar. */
  across: number;
};

export type FourBarPose = {
  b: Vec2;
  c: Vec2;
  /** The coupler (tracing) point. */
  pen: Vec2;
};

export const groundLength = (fourBar: FourBar): number =>
  Math.hypot(fourBar.groundD.x - fourBar.groundA.x, fourBar.groundD.y - fourBar.groundA.y);

/** Both intersections of two circles, or null when they cannot meet. */
export const circleIntersections = (
  centre0: Vec2,
  radius0: number,
  centre1: Vec2,
  radius1: number,
): [Vec2, Vec2] | null => {
  const dx = centre1.x - centre0.x;
  const dy = centre1.y - centre0.y;
  const d = Math.hypot(dx, dy);
  if (d === 0 || d > radius0 + radius1 || d < Math.abs(radius0 - radius1)) {
    return null;
  }
  const along = (d * d + radius0 * radius0 - radius1 * radius1) / (2 * d);
  const h = Math.sqrt(Math.max(radius0 * radius0 - along * along, 0));
  const footX = centre0.x + (along * dx) / d;
  const footY = centre0.y + (along * dy) / d;
  const offsetX = (-dy * h) / d;
  const offsetY = (dx * h) / d;
  return [
    { x: footX + offsetX, y: footY + offsetY },
    { x: footX - offsetX, y: footY - offsetY },
  ];
};

/**
 * Solve the linkage at a crank angle. `elbow` picks the assembly branch
 * (which side of line BD joint C sits on). Null when the loop cannot close.
 */
export const solveFourBar = (
  fourBar: FourBar,
  crankAngle: number,
  elbow: 1 | -1 = 1,
  offset: CouplerOffset = { along: 0.5, across: 0 },
): FourBarPose | null => {
  const b: Vec2 = {
    x: fourBar.groundA.x + Math.cos(crankAngle) * fourBar.crank,
    y: fourBar.groundA.y + Math.sin(crankAngle) * fourBar.crank,
  };
  const hits = circleIntersections(b, fourBar.coupler, fourBar.groundD, fourBar.rocker);
  if (!hits) {
    return null;
  }
  const c = elbow === 1 ? hits[0] : hits[1];
  const ux = (c.x - b.x) / fourBar.coupler;
  const uy = (c.y - b.y) / fourBar.coupler;
  const pen: Vec2 = {
    x: b.x + ux * offset.along * fourBar.coupler - uy * offset.across,
    y: b.y + uy * offset.along * fourBar.coupler + ux * offset.across,
  };
  return { b, c, pen };
};

export type GrashofType =
  | "crank-rocker"
  | "double-crank"
  | "double-rocker"
  | "rocker-crank"
  | "change-point"
  | "triple-rocker";

export type GrashofClass = {
  grashof: boolean;
  type: GrashofType;
  shortestPlusLongest: number;
  otherTwo: number;
};

export type FourBarLengths = { crank: number; coupler: number; rocker: number; ground: number };

/**
 * Grashof: s + l ≤ p + q means at least one link can fully rotate; which link
 * is shortest decides the behaviour (input crank shortest → crank-rocker).
 */
export const classifyGrashof = (lengths: FourBarLengths): GrashofClass => {
  const { crank, coupler, rocker, ground } = lengths;
  const all = [crank, coupler, rocker, ground];
  const shortest = Math.min(...all);
  const longest = Math.max(...all);
  const shortestPlusLongest = shortest + longest;
  const otherTwo = crank + coupler + rocker + ground - shortestPlusLongest;

  if (Math.abs(shortestPlusLongest - otherTwo) < 1e-9) {
    return { grashof: true, type: "change-point", shortestPlusLongest, otherTwo };
  }
  if (shortestPlusLongest > otherTwo) {
    return { grashof: false, type: "triple-rocker", shortestPlusLongest, otherTwo };
  }
  const type: GrashofType =
    shortest === ground
      ? "double-crank"
      : shortest === crank
        ? "crank-rocker"
        : shortest === coupler
          ? "double-rocker"
          : "rocker-crank";
  return { grashof: true, type, shortestPlusLongest, otherTwo };
};

export type CrankArc = {
  /** True when the crank can rotate through a full circle. */
  full: boolean;
  /** Start angle of the largest reachable arc (radians). */
  start: number;
  /** Angular span of that arc (radians); TAU when full, 0 when unassemblable. */
  span: number;
};

/**
 * Reachable crank angles: the loop closes when |BD| stays within
 * [|coupler − rocker|, coupler + rocker]. Sampled; returns the largest
 * contiguous arc so non-Grashof linkages can be rocked between their toggles.
 */
export const crankArc = (fourBar: FourBar, samples = 720): CrankArc => {
  const valid: boolean[] = [];
  const low = Math.abs(fourBar.coupler - fourBar.rocker);
  const high = fourBar.coupler + fourBar.rocker;
  for (let i = 0; i < samples; i += 1) {
    const theta = (i / samples) * TAU;
    const bx = fourBar.groundA.x + Math.cos(theta) * fourBar.crank;
    const by = fourBar.groundA.y + Math.sin(theta) * fourBar.crank;
    const d = Math.hypot(fourBar.groundD.x - bx, fourBar.groundD.y - by);
    valid.push(d >= low && d <= high);
  }

  if (valid.every(Boolean)) {
    return { full: true, start: 0, span: TAU };
  }
  if (!valid.some(Boolean)) {
    return { full: false, start: 0, span: 0 };
  }

  // Longest circular run of valid samples.
  const step = TAU / samples;
  let bestStart = 0;
  let bestLength = 0;
  let runStart = -1;
  // Scan two laps so runs that wrap 0 are seen whole.
  for (let i = 0; i < samples * 2; i += 1) {
    if (valid[i % samples]) {
      if (runStart === -1) {
        runStart = i;
      }
      const length = i - runStart + 1;
      if (length > bestLength) {
        bestLength = Math.min(length, samples);
        bestStart = runStart;
      }
    } else {
      runStart = -1;
    }
  }
  // Span runs from the first to the last valid sample (inclusive), so every
  // angle inside the reported arc actually assembles.
  return { full: false, start: (bestStart % samples) * step, span: (bestLength - 1) * step };
};

export type SweepSample = { angle: number; pose: FourBarPose | null };

/** Sample the coupler curve across the crank's reachable range. */
export const sweepCouplerCurve = (
  fourBar: FourBar,
  elbow: 1 | -1,
  offset: CouplerOffset,
  samples = 240,
): SweepSample[] => {
  const arc = crankArc(fourBar);
  const results: SweepSample[] = [];
  if (arc.span === 0) {
    return results;
  }
  const closed = arc.full;
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const angle = closed ? t * TAU : arc.start + t * arc.span;
    results.push({ angle, pose: solveFourBar(fourBar, angle, elbow, offset) });
  }
  return results;
};
