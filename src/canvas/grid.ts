import type { ViewportState } from "./viewport";

const BASE_WORLD_STEP = 48;
const MIN_SCREEN_STEP = 32;
const MAX_SCREEN_STEP = 128;

export type CanvasGrid = {
  /** Screen-space distance between grid lines. */
  step: number;
  /** Screen-space offset of the grid origin, kept within one step. */
  x: number;
  y: number;
};

/**
 * Screen-space grid that stays anchored to world coordinates: it pans and
 * zooms with the viewport, and re-quantizes its world step in powers of two so
 * cells stay readable at any zoom.
 */
export function gridForViewport(viewport: ViewportState): CanvasGrid {
  let step = BASE_WORLD_STEP * viewport.scale;

  while (step < MIN_SCREEN_STEP) {
    step *= 2;
  }
  while (step > MAX_SCREEN_STEP) {
    step /= 2;
  }

  return {
    step,
    x: viewport.x % step,
    y: viewport.y % step,
  };
}
