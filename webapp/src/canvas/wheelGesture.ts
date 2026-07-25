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
  // Soft knee, not a hard clamp. A hard clamp bounds the big deltas but makes
  // every delta past the cap produce the IDENTICAL factor — so on a browser
  // whose pinch reports coarse deltas (Safari's land above the cap, more so
  // in line mode, where each is multiplied by 16) the zoom quantizes into one
  // repeated step instead of tracking the fingers. tanh is linear for small
  // deltas, so a trackpad's fine gradations survive intact, and asymptotic
  // for large ones, so a mouse notch still can't jump an octave — but no two
  // different deltas ever collapse onto the same step.
  const eased = ZOOM_DELTA_CAP * Math.tanh(deltaY / ZOOM_DELTA_CAP);

  return Math.exp(-eased * ZOOM_SENSITIVITY);
}

/** Zoom by a multiplier anchored at a point in client (screen) coordinates. */
export type PinchZoom = (factor: number, point: { x: number; y: number }) => void;

/**
 * WebKit's own pinch events. Safari does NOT report a trackpad pinch as
 * ctrl+wheel the way Chrome and Firefox do — it emits non-standard
 * `gesturestart`/`gesturechange`/`gestureend`, and leaves its page zoom and
 * tab overview as the default action for anyone who doesn't claim them.
 *
 * Without this a pinch in Safari reaches the canvas erratically at best,
 * while the page itself zooms underneath — which reads as the surface
 * fighting the gesture, or stalling wherever the browser grabbed it.
 * Excalidraw handles these three, which is why the authoring surface stayed
 * clean while everything layered beside it did not.
 *
 * `gesturechange.scale` is CUMULATIVE across one gesture, so it is
 * differentiated here into the per-event multiplier the zoom actions take.
 * `isActive()` lets a wheel handler stand down mid-gesture, in case a WebKit
 * build emits both shapes for the same pinch.
 */
export function attachPinchGestures(
  target: HTMLElement,
  zoom: PinchZoom,
): { dispose: () => void; isActive: () => boolean } {
  type WebKitGestureEvent = Event & { scale?: number; clientX?: number; clientY?: number };

  let active = false;
  let previousScale = 1;

  const onStart = (event: Event) => {
    event.preventDefault();
    active = true;
    previousScale = (event as WebKitGestureEvent).scale ?? 1;
  };

  const onChange = (event: Event) => {
    event.preventDefault();
    const gesture = event as WebKitGestureEvent;
    const scale = gesture.scale;

    if (typeof scale !== "number" || !Number.isFinite(scale) || scale <= 0) {
      return;
    }

    const factor = previousScale > 0 ? scale / previousScale : 1;
    previousScale = scale;

    if (Number.isFinite(factor) && factor > 0) {
      zoom(factor, { x: gesture.clientX ?? 0, y: gesture.clientY ?? 0 });
    }
  };

  const onEnd = (event: Event) => {
    event.preventDefault();
    active = false;
    previousScale = 1;
  };

  target.addEventListener("gesturestart", onStart, { passive: false });
  target.addEventListener("gesturechange", onChange, { passive: false });
  target.addEventListener("gestureend", onEnd, { passive: false });

  return {
    isActive: () => active,
    dispose: () => {
      target.removeEventListener("gesturestart", onStart);
      target.removeEventListener("gesturechange", onChange);
      target.removeEventListener("gestureend", onEnd);
    },
  };
}
