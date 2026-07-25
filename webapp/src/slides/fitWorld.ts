export type WorldFit = { scale: number; left: number; top: number; width: number; height: number };

// Caps ordinary contain-fit blowup. Uncapped, a small-but-real world dropped
// into a big container (a presentation stage, say) can demand a scale in the
// thousands of percent — 8x is generous headroom over any legitimate drawn
// content without reproducing the operator's reported 2700–6000%.
const MAX_FIT_SCALE = 8;

/** Contain-fit a fixed world into a measured container, centered. */
export function fitWorld(
  world: { width: number; height: number },
  width: number,
  height: number,
): WorldFit {
  // A thin-but-real world (a single horizontal line, a wide flat strip) is
  // legitimate drawn content, not a degenerate scene — save()'s element-count
  // guard is the primary defense against an empty scene now, so this just
  // contain-fits normally, same as any other world; MAX_FIT_SCALE below still
  // caps the blowup a very thin world would otherwise demand.
  //
  // A zero/near-zero CONTAINER (an unmeasured 0x0 mount) is left to the plain
  // division below — it naturally lands at scale 0, same as always.
  //
  // A non-finite world (NaN/Infinity — parseSvgSize's char class accepts a
  // malformed viewBox numeral, e.g. "1.2.3" -> NaN) can't be contain-fit at
  // all: Math.min propagates a NaN input regardless of the other arguments,
  // and that NaN would otherwise flow into clampEditorZoom, the app's single
  // zoom-write chokepoint, writing straight into Excalidraw's appState.
  if (!Number.isFinite(world.width) || !Number.isFinite(world.height)) {
    return { scale: 1, left: 0, top: 0, width, height };
  }
  const scale = Math.min(width / world.width, height / world.height, MAX_FIT_SCALE);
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

/**
 * How far the diagram preview's own view may travel, as ABSOLUTE zoom — the
 * figure {@link absoluteZoomPercent} shows. The floor is deliberately
 * generous: pulling back for context is the whole reason to zoom out.
 */
const MIN_DIAGRAM_ZOOM = 0.15;
const MAX_DIAGRAM_ZOOM = 8;

/**
 * Clamp a diagram `view.scale` by the ABSOLUTE zoom it would produce, rather
 * than by the multiplier itself.
 *
 * Bounding the multiplier made the reachable range depend on how much `fit`
 * had already magnified the drawing: a small diagram on a wide window fits at
 * ~3.6x, where the old fixed 0.55 floor stranded the operator at 200% with no
 * way to pull back for context, while the same floor on a 960x540 card
 * reached 73%. Same gesture, same drawing, wildly different limit.
 *
 * Fit itself (`view.scale` of 1) always stays reachable, whatever `fitScale`
 * is — a bound must never make the drawing's own resting view illegal.
 */
export function clampDiagramView(scale: number, fitScale: number): number {
  const fit = fitScale > 0 && Number.isFinite(fitScale) ? fitScale : 1;
  const floor = Math.min(1, MIN_DIAGRAM_ZOOM / fit);
  const ceiling = Math.max(1, MAX_DIAGRAM_ZOOM / fit);

  return Math.min(ceiling, Math.max(floor, scale));
}

/**
 * Excalidraw's own zoom ceiling is 3000% (value 30); the floor matches
 * zoomAtCenterEditor's existing clamp in DrawingSurface. Lives here (not in
 * DrawingSurface.tsx, which pulls in @excalidraw/excalidraw at module scope)
 * so it's importable in a plain unit test. applyInitialAnchor writes an
 * incoming viewport anchor's zoom straight into Excalidraw's appState — the
 * one path that bypassed this clamp — so a degenerate upstream anchor (e.g.
 * from the blown-up fit this file's own clamp above guards against) could
 * otherwise push a raw zoom value past Excalidraw's ceiling.
 */
export function clampEditorZoom(zoom: number): number {
  return Math.min(30, Math.max(0.1, zoom));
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
