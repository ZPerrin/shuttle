export type WorldFit = { scale: number; left: number; top: number; width: number; height: number };

/** Contain-fit a fixed world into a measured container, centered. */
export function fitWorld(
  world: { width: number; height: number },
  width: number,
  height: number,
): WorldFit {
  const scale = Math.min(width / world.width, height / world.height);
  return {
    scale,
    left: (width - world.width * scale) / 2,
    top: (height - world.height * scale) / 2,
    width,
    height,
  };
}

/** World size straight from the exported SVG's viewBox. */
export function parseSvgSize(svgMarkup: string): { width: number; height: number } {
  const match = svgMarkup.match(/viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/);
  if (!match) return { width: 1600, height: 900 };
  return { width: Number(match[1]), height: Number(match[2]) };
}

/**
 * View state that puts the given svg-space anchor at the container center,
 * at the anchor's absolute zoom (screen px per svg px) — the math behind a
 * seamless authoring->preview handoff (see DrawingHandoff in DrawingSurface).
 *
 * Derivation: a preview screen position for svg point p is
 * `fit.left + view.x + p * (fit.scale * view.scale)`. Solving that for
 * view.x with p = anchor and screen position = width/2 gives the x below
 * (symmetric for y); view.scale is chosen so total scale (fit.scale *
 * view.scale) equals anchor.zoom.
 */
/**
 * Absolute zoom (screen px per svg px) as a whole-number percent — the unit
 * the preview's readout shows so it reads identically to the author
 * overlay's `Math.round(zoom.value * 100)` across a Done/Author flip.
 */
export function absoluteZoomPercent(fitScale: number, viewScale: number): number {
  return Math.round(fitScale * viewScale * 100);
}

export function continuityView(
  fit: WorldFit,
  width: number,
  height: number,
  anchor: { x: number; y: number; zoom: number },
): { x: number; y: number; scale: number } {
  const scale = fit.scale > 0 ? anchor.zoom / fit.scale : 1;
  return {
    scale,
    x: width / 2 - fit.left - anchor.x * fit.scale * scale,
    y: height / 2 - fit.top - anchor.y * fit.scale * scale,
  };
}
