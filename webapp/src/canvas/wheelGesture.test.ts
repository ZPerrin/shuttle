import { describe, expect, it } from "vitest";
import { claimPinchGestures, isZoomWheel, pixelDelta, zoomFactorForDelta } from "./wheelGesture";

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

});

// Safari emits its own gesturestart/gesturechange/gestureend alongside the
// ctrl+wheel every browser sends, and runs its page zoom over the top of
// anyone who doesn't claim them.
describe("claimPinchGestures", () => {
  it("claims all three, or Safari runs its page zoom and tab overview", () => {
    const target = document.createElement("div");
    const release = claimPinchGestures(target);

    for (const type of ["gesturestart", "gesturechange", "gestureend"]) {
      const event = gesture(type, 1.2);
      target.dispatchEvent(event);
      expect(event.defaultPrevented, type).toBe(true);
    }
    release();
  });

  it("only suppresses — zoom stays on the ctrl+wheel path both surfaces share", () => {
    // Driving zoom from the gesture stream too put two paths on one gesture,
    // and standing the wheel down mid-gesture traded Safari's smooth wheel
    // stream for a coarser one. That asymmetry is what made the diagram step
    // while the canvas, which never had it, stayed smooth.
    const target = document.createElement("div");
    const release = claimPinchGestures(target);
    const before = target.outerHTML;

    target.dispatchEvent(gesture("gesturestart", 1));
    target.dispatchEvent(gesture("gesturechange", 3));

    expect(target.outerHTML).toBe(before);
    release();
  });

  it("stops claiming after release", () => {
    const target = document.createElement("div");
    claimPinchGestures(target)();

    const event = gesture("gesturechange", 2);
    target.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
  });
});
