import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetViewport, zoomAtPoint } from "./viewport";
import { computeZoomScale, useViewportController } from "./useViewportController";

/**
 * Deterministic requestAnimationFrame clock: frames only run when the test
 * advances time, and each callback receives the advanced timestamp.
 */
function fakeRafClock() {
  let now = 0;
  let nextId = 1;
  const queue = new Map<number, FrameRequestCallback>();

  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    const id = nextId++;
    queue.set(id, callback);
    return id;
  });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
    queue.delete(id);
  });

  return {
    advance(ms: number) {
      now += ms;
      const callbacks = [...queue.values()];
      queue.clear();
      for (const callback of callbacks) {
        callback(now);
      }
    },
    pending() {
      return queue.size;
    },
  };
}

function setReducedMotion(matches: boolean) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(() => false),
      }) as unknown as MediaQueryList,
  );
}

afterEach(() => vi.restoreAllMocks());

describe("useViewportController", () => {
  it("computes zoom scales for in and out steps", () => {
    expect(computeZoomScale(1, "in")).toBe(1.15);
    expect(computeZoomScale(1, "out")).toBe(0.8696);
  });

  it("updates viewport through pan, zoom, reset, and immediate focus actions", () => {
    const { result } = renderHook(() => useViewportController());

    act(() => {
      result.current.actions.pan({ dx: 50, dy: -20 });
    });

    expect(result.current.viewport).toEqual({ x: 50, y: -20, scale: 1 });

    act(() => {
      result.current.actions.zoomToScale(2, { x: 100, y: 100 });
    });

    expect(result.current.viewport).toEqual({ x: 0, y: -140, scale: 2 });

    act(() => {
      result.current.actions.focus(
        { id: "annotation", x: 300, y: 150, scale: 0.5 },
        { width: 800, height: 600 },
        { immediate: true },
      );
    });

    expect(result.current.viewport).toEqual({ x: 250, y: 225, scale: 0.5 });

    act(() => {
      result.current.actions.reset();
    });

    expect(result.current.viewport).toEqual(resetViewport());
  });

  it("sets the viewport immediately when requested", () => {
    const { result } = renderHook(() => useViewportController());

    act(() => {
      result.current.setViewportImmediately({ x: 10, y: 12, scale: 1.5 });
    });

    expect(result.current.viewport).toEqual({ x: 10, y: 12, scale: 1.5 });
  });

  it("flies focus targets over an eased viewport path and lands exactly", () => {
    const clock = fakeRafClock();
    const { result } = renderHook(() => useViewportController());
    const destination = { x: 250, y: 225, scale: 0.5 };

    act(() => {
      result.current.actions.focus(
        { id: "annotation", x: 300, y: 150, scale: 0.5 },
        { width: 800, height: 600 },
      );
    });

    expect(result.current.viewport).toEqual(resetViewport());

    act(() => {
      clock.advance(16);
      clock.advance(240);
    });

    const midway = result.current.viewport;
    expect(midway).not.toEqual(resetViewport());
    expect(midway).not.toEqual(destination);

    act(() => {
      clock.advance(600);
    });

    expect(result.current.viewport).toEqual(destination);
    expect(clock.pending()).toBe(0);
  });

  it("anchors keyboard zoom flights at the given point", () => {
    const clock = fakeRafClock();
    const { result } = renderHook(() => useViewportController());
    const point = { x: 100, y: 100 };

    act(() => {
      result.current.setViewportImmediately({ x: 40, y: -30, scale: 1 });
    });
    const start = result.current.viewport;
    const worldAtPoint = (point.x - start.x) / start.scale;

    act(() => {
      result.current.actions.flyToScale(2, point);
      clock.advance(16);
      clock.advance(200);
    });

    const midway = result.current.viewport;
    expect(midway.scale).toBeGreaterThan(1);
    expect(midway.scale).toBeLessThan(2);
    expect((point.x - midway.x) / midway.scale).toBeCloseTo(worldAtPoint, 6);

    act(() => {
      clock.advance(600);
    });

    expect(result.current.viewport).toEqual(zoomAtPoint(start, { point, nextScale: 2 }));
  });

  it("lands focus immediately when reduced motion is preferred", () => {
    setReducedMotion(true);
    const raf = vi.spyOn(window, "requestAnimationFrame");
    const { result } = renderHook(() => useViewportController());

    act(() => {
      result.current.actions.focus(
        { id: "annotation", x: 300, y: 150, scale: 0.5 },
        { width: 800, height: 600 },
      );
    });

    expect(result.current.viewport).toEqual({ x: 250, y: 225, scale: 0.5 });
    expect(raf).not.toHaveBeenCalled();
  });

  it("cancels an in-flight viewport move when a gesture takes over", () => {
    const clock = fakeRafClock();
    const { result } = renderHook(() => useViewportController());

    act(() => {
      result.current.actions.focus(
        { id: "annotation", x: 300, y: 150, scale: 0.5 },
        { width: 800, height: 600 },
      );
      clock.advance(16);
      clock.advance(100);
    });

    act(() => {
      result.current.actions.pan({ dx: 5, dy: 5 });
    });
    const afterPan = result.current.viewport;

    act(() => {
      clock.advance(600);
    });

    expect(result.current.viewport).toEqual(afterPan);
    expect(clock.pending()).toBe(0);
  });
});
