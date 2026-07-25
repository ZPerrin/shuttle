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
 *
 * The sensitivity is tuned against a macOS trackpad pinch, which is the input
 * that matters: it emits a burst of deltas around 1-5, so a rate that feels
 * fine for a mouse's 120-unit notches makes a whole pinch gesture travel a
 * couple of percent. 0.012 puts one unit of delta at ~1.2%, which matches the
 * rate Excalidraw's own editor uses (`zoom + delta/100`, linearized about
 * zoom 1) — the reference point, since the authoring surface sits right next
 * to this one and switching between them should not feel like a gear change.
 */
const ZOOM_DELTA_CAP = 25;
const ZOOM_SENSITIVITY = 0.012;

export function zoomFactorForDelta(deltaY: number): number {
  const capped = Math.max(-ZOOM_DELTA_CAP, Math.min(ZOOM_DELTA_CAP, deltaY));

  return Math.exp(-capped * ZOOM_SENSITIVITY);
}

/**
 * Suppress WebKit's own pinch handling, and nothing else.
 *
 * Safari emits non-standard `gesturestart`/`gesturechange`/`gestureend`
 * alongside the ctrl+wheel every browser sends, and leaves its page zoom and
 * tab overview as the default action for whoever doesn't claim them — which
 * is what took the gesture away mid-zoom and popped out to the tab overview.
 *
 * Claiming them is ALL this does. Zoom stays on the ctrl+wheel path, the one
 * both surfaces already share: driving zoom from the gesture stream as well
 * put two paths on one gesture, and suppressing the wheel while a gesture ran
 * traded Safari's smooth wheel stream for a coarser one — which is exactly
 * how the diagram came to step while the canvas, without that suppression,
 * stayed smooth.
 */
export function claimPinchGestures(target: HTMLElement): () => void {
  const claim = (event: Event) => event.preventDefault();

  target.addEventListener("gesturestart", claim, { passive: false });
  target.addEventListener("gesturechange", claim, { passive: false });
  target.addEventListener("gestureend", claim, { passive: false });

  return () => {
    target.removeEventListener("gesturestart", claim);
    target.removeEventListener("gesturechange", claim);
    target.removeEventListener("gestureend", claim);
  };
}
