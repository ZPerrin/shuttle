/**
 * The one wheel vocabulary every pannable surface speaks — the canvas scene
 * and the diagram slide's own view. Two surfaces reading the same gesture two
 * ways is what made the canvas feel wrong before this existed: a trackpad
 * scroll zoomed here and zoomed there, and nothing panned.
 */

/**
 * A trackpad PINCH reaches the page as a wheel event with `ctrlKey` set — the
 * browser synthesizes the modifier, so a pinch and a deliberate Ctrl+wheel are
 * indistinguishable by design, and both mean zoom. Everything else is a
 * two-finger scroll, which means pan.
 */
export function isZoomWheel(event: { ctrlKey: boolean; metaKey: boolean }): boolean {
  return event.ctrlKey || event.metaKey;
}

/**
 * Wheel deltas arrive in one of three units (`deltaMode`): pixels from a
 * trackpad, lines from most mouse wheels, pages from a few. Normalize to
 * pixels so one gesture doesn't travel sixteen times further than another.
 */
const LINE_DELTA_PX = 16;
const PAGE_DELTA_PX = 400;

export function pixelDelta(value: number, deltaMode: number): number {
  if (deltaMode === 1) {
    return value * LINE_DELTA_PX;
  }

  if (deltaMode === 2) {
    return value * PAGE_DELTA_PX;
  }

  return value;
}

/**
 * A pinch reports many small deltas; a mouse wheel held with Ctrl reports a
 * few large ones. Cap the per-event travel before the exponent so one mouse
 * notch can't jump several octaves, then read it as a multiplier — zoom is
 * multiplicative, so an exponential keeps the gesture's feel constant at
 * every scale.
 */
const ZOOM_DELTA_CAP = 60;
const ZOOM_SENSITIVITY = 0.005;

export function zoomFactorForDelta(deltaY: number): number {
  const capped = Math.max(-ZOOM_DELTA_CAP, Math.min(ZOOM_DELTA_CAP, deltaY));

  return Math.exp(-capped * ZOOM_SENSITIVITY);
}
