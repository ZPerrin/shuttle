import { describe, expect, it, vi } from "vitest";
import { attachPinchGestures, isZoomWheel, pixelDelta, zoomFactorForDelta } from "./wheelGesture";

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

  it("never collapses two different deltas onto the same step", () => {
    // The knee is soft, not a clamp. A hard clamp bounded the big deltas but
    // made everything past it identical, so a browser reporting coarse pinch
    // deltas (Safari's, especially in line mode) quantized into one repeated
    // step instead of tracking the fingers.
    const coarse = [30, 48, 64, 96, 120].map(zoomFactorForDelta);

    for (let i = 1; i < coarse.length; i += 1) {
      expect(coarse[i], `delta ${i}`).toBeLessThan(coarse[i - 1]);
    }
  });

  it("keeps fine trackpad gradations proportional", () => {
    // Small deltas sit in the knee's linear region, so twice the delta is
    // very nearly twice the travel — the property that makes a pinch feel
    // continuous rather than notched.
    const one = Math.log(zoomFactorForDelta(-2));
    const two = Math.log(zoomFactorForDelta(-4));

    expect(two / one).toBeCloseTo(2, 1);
  });
});

// Safari does not report a trackpad pinch as ctrl+wheel — it emits its own
// gesturestart/gesturechange/gestureend, whose `scale` is CUMULATIVE across
// the gesture rather than per-event.
describe("attachPinchGestures", () => {
  it("differentiates the cumulative scale into per-event factors", () => {
    const target = document.createElement("div");
    const zoom = vi.fn();
    const pinch = attachPinchGestures(target, zoom);

    target.dispatchEvent(gesture("gesturestart", 1));
    target.dispatchEvent(gesture("gesturechange", 1.5));
    target.dispatchEvent(gesture("gesturechange", 3));

    // 1 -> 1.5 -> 3 is 1.5x then 2x, not 1.5x then 3x.
    expect(zoom.mock.calls.map(([factor]) => factor)).toEqual([1.5, 2]);
    pinch.dispose();
  });

  it("anchors each step at the gesture's own client point", () => {
    const target = document.createElement("div");
    const zoom = vi.fn();
    const pinch = attachPinchGestures(target, zoom);

    target.dispatchEvent(gesture("gesturestart", 1));
    target.dispatchEvent(gesture("gesturechange", 2, 300, 200));

    expect(zoom).toHaveBeenCalledWith(2, { x: 300, y: 200 });
    pinch.dispose();
  });

  it("claims all three events, or Safari runs its page zoom and tab overview", () => {
    const target = document.createElement("div");
    const pinch = attachPinchGestures(target, vi.fn());

    for (const type of ["gesturestart", "gesturechange", "gestureend"]) {
      const event = gesture(type, 1.2);
      target.dispatchEvent(event);
      expect(event.defaultPrevented, type).toBe(true);
    }
    pinch.dispose();
  });

  it("reports the gesture as active only between start and end", () => {
    const target = document.createElement("div");
    const pinch = attachPinchGestures(target, vi.fn());

    expect(pinch.isActive()).toBe(false);
    target.dispatchEvent(gesture("gesturestart", 1));
    // A wheel handler stands down on this, in case a build emits both shapes.
    expect(pinch.isActive()).toBe(true);
    target.dispatchEvent(gesture("gestureend", 1.4));
    expect(pinch.isActive()).toBe(false);
    pinch.dispose();
  });

  it("ignores a degenerate scale rather than writing NaN into the viewport", () => {
    const target = document.createElement("div");
    const zoom = vi.fn();
    const pinch = attachPinchGestures(target, zoom);

    target.dispatchEvent(gesture("gesturestart", 1));
    target.dispatchEvent(gesture("gesturechange", 0));
    target.dispatchEvent(gesture("gesturechange", Number.NaN));

    expect(zoom).not.toHaveBeenCalled();
    pinch.dispose();
  });

  it("stops listening after dispose", () => {
    const target = document.createElement("div");
    const zoom = vi.fn();
    const pinch = attachPinchGestures(target, zoom);

    pinch.dispose();
    target.dispatchEvent(gesture("gesturestart", 1));
    target.dispatchEvent(gesture("gesturechange", 2));

    expect(zoom).not.toHaveBeenCalled();
  });
});
