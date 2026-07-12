/**
 * Fourier epicycles.
 *
 * A genuine finite Fourier series: the discrete Fourier transform of a closed
 * loop of points yields one rotating circle per frequency; chained tip-to-tip
 * and summed, the final tip retraces the target figure exactly when every
 * term is used, and gracefully approximates it with fewer.
 */

import { TAU, type Vec2 } from "./gears";

export type EpicycleTerm = {
  /** Signed integer frequency, cycles per traversal. */
  freq: number;
  re: number;
  im: number;
  /** Circle radius. */
  amp: number;
  /** Starting angle. */
  phase: number;
};

/** DFT of a point loop, treating points as complex numbers x + iy. */
export const dft = (points: Vec2[]): EpicycleTerm[] => {
  const n = points.length;
  const terms: EpicycleTerm[] = [];
  for (let k = 0; k < n; k += 1) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i += 1) {
      const angle = (-TAU * k * i) / n;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      re += points[i].x * cos - points[i].y * sin;
      im += points[i].x * sin + points[i].y * cos;
    }
    re /= n;
    im /= n;
    // Map bin k to a signed frequency so high bins spin backwards, not fast.
    const freq = k <= n / 2 ? k : k - n;
    terms.push({ freq, re, im, amp: Math.hypot(re, im), phase: Math.atan2(im, re) });
  }
  return terms;
};

/** Largest circles first — the order in which terms earn their keep. */
export const sortByAmplitude = (terms: EpicycleTerm[]): EpicycleTerm[] =>
  [...terms].sort((a, b) => b.amp - a.amp);

/**
 * Joint positions of the epicycle chain at time t ∈ [0, 1): starts at the
 * origin, one entry per term, ending at the drawing tip.
 */
export const chainPositions = (terms: EpicycleTerm[], t: number): Vec2[] => {
  const joints: Vec2[] = [{ x: 0, y: 0 }];
  let x = 0;
  let y = 0;
  for (const term of terms) {
    const angle = TAU * term.freq * t + term.phase;
    x += term.amp * Math.cos(angle);
    y += term.amp * Math.sin(angle);
    joints.push({ x, y });
  }
  return joints;
};

/** The tip of the chain — the partial Fourier sum at time t. */
export const reconstructPoint = (terms: EpicycleTerm[], t: number): Vec2 => {
  let x = 0;
  let y = 0;
  for (const term of terms) {
    const angle = TAU * term.freq * t + term.phase;
    x += term.amp * Math.cos(angle);
    y += term.amp * Math.sin(angle);
  }
  return { x, y };
};

/** RMS distance between the partial sum and the target at its sample times. */
export const reconstructionError = (terms: EpicycleTerm[], target: Vec2[]): number => {
  const n = target.length;
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    const p = reconstructPoint(terms, i / n);
    const dx = p.x - target[i].x;
    const dy = p.y - target[i].y;
    sum += dx * dx + dy * dy;
  }
  return Math.sqrt(sum / n);
};
