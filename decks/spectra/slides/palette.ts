/**
 * Palette plumbing shared by the painted slides: hex ramps for canvas 2D,
 * and the cosine palette (Iñigo Quílez's) that mirrors the plasma shader
 * so the WebGL slide and its 2D fallback speak the same color language.
 */

export type Rgb = { r: number; g: number; b: number };

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

export function hexToRgb(hex: string): Rgb {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const value = parseInt(full, 16);
  return { r: (value >> 16) & 0xff, g: (value >> 8) & 0xff, b: value & 0xff };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const part = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

/** Linear mix of two hex colors, t clamped to [0, 1]. */
export function mixHex(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const k = clamp01(t);
  return rgbToHex({
    r: ca.r + (cb.r - ca.r) * k,
    g: ca.g + (cb.g - ca.g) * k,
    b: ca.b + (cb.b - ca.b) * k,
  });
}

/** Piecewise-linear sample of a hex ramp; t clamped to [0, 1]. */
export function sampleRamp(stops: readonly string[], t: number): string {
  if (stops.length === 1) {
    return stops[0];
  }
  const k = clamp01(t) * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(k));
  return mixHex(stops[index], stops[index + 1], k - index);
}

/** hex + alpha → an rgba() string canvas can drink directly. */
export function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp01(alpha)})`;
}

/**
 * col(t) = a + b·cos(2π(c·t + d)), each channel clamped to [0, 1].
 * The plasma slide's GLSL uses the same constants; this powers its fallback.
 */
export function cosPalette(
  t: number,
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  c: readonly [number, number, number],
  d: readonly [number, number, number],
): [number, number, number] {
  const channel = (i: 0 | 1 | 2) => clamp01(a[i] + b[i] * Math.cos(Math.PI * 2 * (c[i] * t + d[i])));
  return [channel(0), channel(1), channel(2)];
}
