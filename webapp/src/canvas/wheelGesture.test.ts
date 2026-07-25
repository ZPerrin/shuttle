import { describe, expect, it, vi } from "vitest";
import {
  attachPinchGestures,
  isCanvasZoomWheel,
  isZoomWheel,
  pixelDelta,
  zoomFactorForDelta,
} from "./wheelGesture";

/** Stand in for a WebKit GestureEvent, which jsdom has no constructor for. */
function gesture(type: string, scale: number, clientX = 0, clientY = 0) {
  const event = new Event(type, { bubbles: true, cancelable: true });

  return Object.assign(event, { scale, clientX, clientY });
}

describe("isZoomWheel", () => {
  it("reads ctrl or meta as the pinch the browser synthesizes", () => {
    expect(isZoomWheel({ ctrlKey: true, metaKey: false })).toBe(true);
    expect(isZoomWheel({ ctrlKey: false, metaKey: true })).toBe(true);
    expect(isZoomWheel({ ctrlKey: false, metaKey: false })).toBe(false);
  });
});

describe("isCanvasZoomWheel", () => {
  it("zooms modified wheel and pinch-style events", () => {
    expect(isCanvasZoomWheel({ ctrlKey: true, metaKey: false, deltaMode: 0, deltaX: 0, deltaY: -4 })).toBe(true);
    expect(isCanvasZoomWheel({ ctrlKey: false, metaKey: true, deltaMode: 0, deltaX: 0, deltaY: -4 })).toBe(true);
  });

  it("zooms unmodified mouse-wheel notches", () => {
    expect(isCanvasZoomWheel({ ctrlKey: false, metaKey: false, deltaMode: 1, deltaX: 0, deltaY: 3 })).toBe(true);
    expect(isCanvasZoomWheel({ ctrlKey: false, metaKey: false, deltaMode: 0, deltaX: 0, deltaY: -120 })).toBe(true);
  });

  it("keeps precise trackpad scroll gestures as pan", () => {
    expect(isCanvasZoomWheel({ ctrlKey: false, metaKey: false, deltaMode: 0, deltaX: 12, deltaY: 40 })).toBe(false);
    expect(isCanvasZoomWheel({ ctrlKey: false, metaKey: false, deltaMode: 0, deltaX: 0, deltaY: 4 })).toBe(false);
  });
});

describe("pixelDelta", () => {
  it("normalizes line and page modes so one gesture doesn't outrun another", () => {
    expect(pixelDelta(3, 0)).toBe(3);
    expect(pixelDelta(3, 1)).toBe(48);
    expect(pixelDelta(1, 2)).toBe(400);
  });
});

describe("zoomFactorForDelta", () => {
  it("is reciprocal in the two directions, so a pinch out undoes a pinch in", () => {
    expect(zoomFactorForDelta(10) * zoomFactorForDelta(-10)).toBeCloseTo(1, 10);
  });

  it("moves a trackpad-sized delta enough to feel", () => {
    // A macOS pinch emits a burst of deltas around 1-5; thirty of them should
    // roughly triple, not creep a couple of percent.
    expect(zoomFactorForDelta(-3) ** 30).toBeGreaterThan(2.5);
  });

  it("caps a mouse notch so one click cannot jump several octaves", () => {
    expect(zoomFactorForDelta(-900)).toBeLessThan(1.4);
    expect(zoomFactorForDelta(900)).toBeGreaterThan(0.7);
  });

});

// Safari's pinch must be both CLAIMED and DRIVEN. Leaving these unclaimed
// lets Safari run its page zoom and tab overview over the top; claiming them
// without driving zoom kills zoom in Safari outright, because preventing the
// gesture's default also stops the ctrl+wheel it would otherwise synthesize.
describe("attachPinchGestures", () => {
  it("differentiates the cumulative scale into per-event factors", () => {
    const target = document.createElement("div");
    const zoom = vi.fn();
    const release = attachPinchGestures(target, zoom);

    target.dispatchEvent(gesture("gesturestart", 1));
    target.dispatchEvent(gesture("gesturechange", 1.5));
    target.dispatchEvent(gesture("gesturechange", 3));

    // 1 -> 1.5 -> 3 is 1.5x then 2x, not 1.5x then 3x.
    expect(zoom.mock.calls.map(([factor]) => factor)).toEqual([1.5, 2]);
    release();
  });

  it("anchors each step at the gesture's own client point", () => {
    const target = document.createElement("div");
    const zoom = vi.fn();
    const release = attachPinchGestures(target, zoom);

    target.dispatchEvent(gesture("gesturestart", 1));
    target.dispatchEvent(gesture("gesturechange", 2, 300, 200));

    expect(zoom).toHaveBeenCalledWith(2, { x: 300, y: 200 });
    release();
  });

  it("claims all three, or Safari runs its page zoom and tab overview", () => {
    const target = document.createElement("div");
    const release = attachPinchGestures(target, vi.fn());

    for (const type of ["gesturestart", "gesturechange", "gestureend"]) {
      const event = gesture(type, 1.2);
      target.dispatchEvent(event);
      expect(event.defaultPrevented, type).toBe(true);
    }
    release();
  });

  it("stops the gesture reaching an ancestor that also zooms", () => {
    // These bubble, and the canvas shell attaches the same listeners further
    // up: without this a pinch over a diagram zoomed the diagram AND the
    // canvas underneath it at the same time.
    const host = document.createElement("div");
    const target = document.createElement("div");
    host.append(target);
    const hostZoom = vi.fn();
    const releaseHost = attachPinchGestures(host, hostZoom);
    const release = attachPinchGestures(target, vi.fn());

    target.dispatchEvent(gesture("gesturestart", 1));
    target.dispatchEvent(gesture("gesturechange", 2));

    expect(hostZoom).not.toHaveBeenCalled();
    release();
    releaseHost();
  });

  it("ignores a degenerate scale rather than writing NaN into the viewport", () => {
    const target = document.createElement("div");
    const zoom = vi.fn();
    const release = attachPinchGestures(target, zoom);

    target.dispatchEvent(gesture("gesturestart", 1));
    target.dispatchEvent(gesture("gesturechange", 0));
    target.dispatchEvent(gesture("gesturechange", Number.NaN));

    expect(zoom).not.toHaveBeenCalled();
    release();
  });

  it("stops listening after release", () => {
    const target = document.createElement("div");
    const zoom = vi.fn();
    attachPinchGestures(target, zoom)();

    const event = gesture("gesturechange", 2);
    target.dispatchEvent(event);

    expect(zoom).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });
});
