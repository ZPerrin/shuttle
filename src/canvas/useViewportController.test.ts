import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { resetViewport } from "./viewport";
import { computeZoomScale, useViewportController } from "./useViewportController";

describe("useViewportController", () => {
  it("computes zoom scales for in and out steps", () => {
    expect(computeZoomScale(1, "in")).toBe(1.15);
    expect(computeZoomScale(1, "out")).toBe(0.8696);
  });

  it("updates viewport through pan, zoom, reset, and focus actions", () => {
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
});
