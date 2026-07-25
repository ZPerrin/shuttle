/**
 * The one wheel vocabulary every pannable surface speaks — the canvas scene
 * and the diagram slide's own view. Two surfaces reading the same gesture two
 * ways is what made the canvas feel wrong before this existed: a trackpad
 * scroll zoomed here and zoomed there, and nothing panned.
 */

/**
 * A trackpad PINCH reaches the page as a wheel event with `ctrlKey` set - the
 * browser synthesizes the modifier, so a pinch and a deliberate Ctrl+wheel are
 * indistinguishable by design, and both mean zoom.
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
const MOUSE_WHEEL_NOTCH_PX = 80;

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
 * Canvas-level wheel intent. Pinch/modified wheel always zooms. A plain
 * vertical mouse-wheel notch should also zoom on desktop Windows-style input,
 * while precise trackpad scrolls keep panning: horizontal component, small
 * pixel deltas, or diagonal movement all stay pan.
 */
export function isCanvasZoomWheel(event: {
  ctrlKey: boolean;
  metaKey: boolean;
  deltaMode: number;
  deltaX: number;
  deltaY: number;
}): boolean {
  if (isZoomWheel(event)) {
    return true;
  }

  const deltaX = pixelDelta(event.deltaX, event.deltaMode);
  const deltaY = pixelDelta(event.deltaY, event.deltaMode);

  if (Math.abs(deltaX) > 0 || Math.abs(deltaY) === 0) {
    return false;
  }

  return event.deltaMode !== 0 || Math.abs(deltaY) >= MOUSE_WHEEL_NOTCH_PX;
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

/** Zoom by a multiplier anchored at a point in client (screen) coordinates. */
export type PinchZoom = (factor: number, point: { x: number; y: number }) => void;

/**
 * WebKit's own pinch events, which have to both be CLAIMED and DRIVE the
 * zoom — established the hard way, from two observed states:
 *
 * - Leaving them unclaimed lets Safari run its page zoom and tab overview
 *   over the top of the gesture.
 * - Claiming them without driving zoom kills zoom in Safari outright, so
 *   preventing the gesture's default also stops the ctrl+wheel Safari would
 *   otherwise synthesize from it. Claiming is not free; it takes ownership.
 *
 * So this claims them AND zooms. Chrome and Firefox never fire these, and
 * keep using the ctrl+wheel path; Safari fires both, and both zooming is what
 * makes it smooth — the wheel stream fills the gaps between gesture events.
 * Do NOT add a guard that stands the wheel down mid-gesture: with only the
 * sparser gesture stream left, the zoom visibly steps.
 *
 * `gesturechange.scale` is CUMULATIVE across one gesture, so it is
 * differentiated here into the per-event multiplier the zoom actions take.
 */
export function attachPinchGestures(target: HTMLElement, zoom: PinchZoom): () => void {
  type WebKitGestureEvent = Event & { scale?: number; clientX?: number; clientY?: number };

  let previousScale = 1;

  // stopPropagation as well as preventDefault: these bubble, and the canvas
  // shell attaches the same listeners further up. Without it a pinch over a
  // diagram zooms the diagram AND the canvas underneath it — the wheel path
  // has always stopped propagation for exactly this reason.
  const claim = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const onStart = (event: Event) => {
    claim(event);
    previousScale = (event as WebKitGestureEvent).scale ?? 1;
  };

  const onChange = (event: Event) => {
    claim(event);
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
    claim(event);
    previousScale = 1;
  };

  target.addEventListener("gesturestart", onStart, { passive: false });
  target.addEventListener("gesturechange", onChange, { passive: false });
  target.addEventListener("gestureend", onEnd, { passive: false });

  return () => {
    target.removeEventListener("gesturestart", onStart);
    target.removeEventListener("gesturechange", onChange);
    target.removeEventListener("gestureend", onEnd);
  };
}
