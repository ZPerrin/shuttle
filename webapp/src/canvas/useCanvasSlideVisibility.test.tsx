import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useCanvasSlideVisibility } from "./slideVisibility";

describe("canvas visibility measurement timing", () => {
  afterEach(() => vi.restoreAllMocks());

  it("measures layout commits at once and shares one deferred measurement across camera frames", () => {
    let frames: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) =>
      frames.push(callback),
    );
    const root = document.createElement("section");
    const measured = vi.spyOn(root, "getBoundingClientRect");
    const rootRef = { current: root };
    const { rerender } = renderHook(
      ({ x, layoutSignature }) =>
        useCanvasSlideVisibility({ rootRef, viewport: { x, y: 0, scale: 1 }, layoutSignature }),
      { initialProps: { x: 0, layoutSignature: "stack" } },
    );
    const flush = () => {
      const batch = frames;
      frames = [];
      act(() => {
        for (const callback of batch) callback(0);
      });
    };
    flush();
    measured.mockClear();

    rerender({ x: 0, layoutSignature: "row" });
    expect(measured).toHaveBeenCalledTimes(1);
    measured.mockClear();

    rerender({ x: 10, layoutSignature: "row" });
    rerender({ x: 20, layoutSignature: "row" });
    expect(measured).not.toHaveBeenCalled();
    expect(frames).toHaveLength(1);
    flush();
    expect(measured).toHaveBeenCalledTimes(1);
  });
});
