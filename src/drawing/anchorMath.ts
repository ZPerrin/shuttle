// src/drawing/anchorMath.ts
//
// The svg<->scene viewport anchor math shared by DrawingSurface's exit path
// (save(), computing DrawingHandoff.anchor) and entry path
// (applyInitialAnchor, consuming that same anchor to restore the viewport).
// Extracted because the two directions were previously written out
// separately inline and had to be kept manually in sync as exact inverses.

export type Point = { x: number; y: number };

/**
 * scene -> svg export coordinates. exportToSvg lays its viewBox out at
 * `(min - padding)`, so a scene point maps into that space by shifting out
 * the bounds' origin and back in by the padding.
 */
export function sceneToSvg(scene: Point, min: Point, padding: number): Point {
  return { x: scene.x - min.x + padding, y: scene.y - min.y + padding };
}

/** Inverse of {@link sceneToSvg}. */
export function svgToScene(svg: Point, min: Point, padding: number): Point {
  return { x: svg.x + min.x - padding, y: svg.y + min.y - padding };
}

/**
 * Excalidraw's screen<->scene relation along one axis, evaluated at the
 * viewport center: `scene = size / 2 / zoom - scroll`. Solving that same
 * equation for `scroll` given `scene` yields the identical formula — it's a
 * self-inverse (involution): applying it twice returns the original value.
 * Both directions in DrawingSurface (save() deriving scene from scroll,
 * applyInitialAnchor deriving scroll from scene) call this one function.
 */
export function centerAxis(value: number, viewportSize: number, zoom: number): number {
  return viewportSize / 2 / zoom - value;
}

/** Bounds of the drawn scene, as returned by Excalidraw's getCommonBounds. */
export type SceneBounds = { minX: number; minY: number };

/** Viewport shape needed to locate its center in scene coordinates. */
export type Viewport = {
  width: number;
  height: number;
  zoom: number;
  scrollX: number;
  scrollY: number;
};

/** The svg-space viewport anchor exchanged across the author/preview handoff. */
export type SvgAnchor = { x: number; y: number; zoom: number };

/**
 * Exit-side mapping: the current viewport's center, in scene coordinates,
 * then shifted into the exported svg's coordinate space. Mirrors the inverse
 * performed by {@link svgAnchorToScroll}.
 */
export function viewportCenterToSvgAnchor(
  viewport: Viewport,
  bounds: SceneBounds,
  padding: number,
): SvgAnchor {
  const sceneX = centerAxis(viewport.scrollX, viewport.width, viewport.zoom);
  const sceneY = centerAxis(viewport.scrollY, viewport.height, viewport.zoom);
  const svg = sceneToSvg(
    { x: sceneX, y: sceneY },
    { x: bounds.minX, y: bounds.minY },
    padding,
  );
  return { x: svg.x, y: svg.y, zoom: viewport.zoom };
}

/**
 * Entry-side mapping: given an svg-space anchor (as produced by
 * {@link viewportCenterToSvgAnchor}), the scroll values that place the
 * anchor's scene point back at the viewport's center at the anchor's zoom.
 */
export function svgAnchorToScroll(
  anchor: SvgAnchor,
  viewportSize: { width: number; height: number },
  bounds: SceneBounds,
  padding: number,
): { scrollX: number; scrollY: number } {
  const scene = svgToScene(anchor, { x: bounds.minX, y: bounds.minY }, padding);
  return {
    scrollX: centerAxis(scene.x, viewportSize.width, anchor.zoom),
    scrollY: centerAxis(scene.y, viewportSize.height, anchor.zoom),
  };
}
