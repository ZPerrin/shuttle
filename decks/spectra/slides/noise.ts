/**
 * 2D value noise, fractal Brownian motion, and curl — the vector field that
 * advects the flow slide's particles. Everything is deterministic in
 * (x, y, seed) so the reduced-motion still frame is reproducible.
 */

/** Deterministic lattice hash → [0, 1). */
export function hash2(x: number, y: number, seed = 0): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Quintic fade (Perlin's), C2-continuous at lattice points. */
function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Smooth 2D value noise in [-1, 1]. */
export function valueNoise2(x: number, y: number, seed = 0): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const u = fade(fx);
  const v = fade(fy);

  const a = hash2(x0, y0, seed);
  const b = hash2(x0 + 1, y0, seed);
  const c = hash2(x0, y0 + 1, seed);
  const d = hash2(x0 + 1, y0 + 1, seed);

  const value = a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  return value * 2 - 1;
}

/** Fractal value noise, normalized so the result stays in [-1, 1]. */
export function fbm2(x: number, y: number, seed = 0, octaves = 3): number {
  let sum = 0;
  let amplitude = 1;
  let range = 0;
  let fx = x;
  let fy = y;
  for (let i = 0; i < octaves; i += 1) {
    sum += valueNoise2(fx, fy, seed + i * 131) * amplitude;
    range += amplitude;
    amplitude *= 0.5;
    fx = fx * 2.03 + 19.19;
    fy = fy * 2.03 - 7.31;
  }
  return sum / range;
}

/**
 * Curl of the fbm scalar field: divergence-free, so particles swirl forever
 * instead of clumping. Returns a unit-scale (not normalized) vector.
 */
export function curl2(
  x: number,
  y: number,
  seed = 0,
  octaves = 3,
  eps = 0.01,
): { x: number; y: number } {
  const dPsiDy = (fbm2(x, y + eps, seed, octaves) - fbm2(x, y - eps, seed, octaves)) / (2 * eps);
  const dPsiDx = (fbm2(x + eps, y, seed, octaves) - fbm2(x - eps, y, seed, octaves)) / (2 * eps);
  return { x: dPsiDy, y: -dPsiDx };
}
