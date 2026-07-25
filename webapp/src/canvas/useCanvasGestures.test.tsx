import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useCanvasGestures } from "./useCanvasGestures";

type GestureHarnessProps = {
  onPan?: (delta: { dx: number; dy: number }) => void;
  onZoomBy?: (factor: number, point: { x: number; y: number }) => void;
};

function GestureHarness({ onPan = vi.fn(), onZoomBy = vi.fn() }: GestureHarnessProps) {
  const handlers = useCanvasGestures({ pan: onPan, zoomBy: onZoomBy });

  return <section data-testid="canvas-shell" {...handlers} />;
}

describe("useCanvasGestures", () => {
  it("lets click targets survive until pointer movement becomes a drag", () => {
    const onPan = vi.fn();
    render(<GestureHarness onPan={onPan} />);

    const canvasShell = screen.getByTestId("canvas-shell");
    const setPointerCapture = vi.fn();
    const releasePointerCapture = vi.fn();
    const hasPointerCapture = vi.fn(() => false);

    Object.defineProperty(canvasShell, "setPointerCapture", { value: setPointerCapture });
    Object.defineProperty(canvasShell, "releasePointerCapture", { value: releasePointerCapture });
    Object.defineProperty(canvasShell, "hasPointerCapture", { value: hasPointerCapture });

    fireEvent.pointerDown(canvasShell, { pointerId: 1, clientX: 10, clientY: 10 });

    expect(setPointerCapture).not.toHaveBeenCalled();

    fireEvent.pointerMove(canvasShell, { pointerId: 1, clientX: 11, clientY: 11 });

    expect(setPointerCapture).not.toHaveBeenCalled();
    expect(onPan).not.toHaveBeenCalled();

    fireEvent.pointerMove(canvasShell, { pointerId: 1, clientX: 20, clientY: 18 });

    expect(setPointerCapture).toHaveBeenCalledWith(1);
    expect(onPan).toHaveBeenCalledWith({ dx: 9, dy: 7 });
  });

  it("pans on a plain wheel, against the delta, on both axes", () => {
    const onPan = vi.fn();
    const onZoomBy = vi.fn();
    render(<GestureHarness onPan={onPan} onZoomBy={onZoomBy} />);

    // A two-finger trackpad scroll: the gesture every other canvas tool pans
    // with, and what this hook used to zoom on.
    fireEvent.wheel(screen.getByTestId("canvas-shell"), { deltaX: 12, deltaY: 40 });

    expect(onPan).toHaveBeenCalledWith({ dx: -12, dy: -40 });
    expect(onZoomBy).not.toHaveBeenCalled();
  });

  it("zooms on an unmodified vertical mouse-wheel notch", () => {
    const onPan = vi.fn();
    const onZoomBy = vi.fn();
    render(<GestureHarness onPan={onPan} onZoomBy={onZoomBy} />);

    fireEvent.wheel(screen.getByTestId("canvas-shell"), { deltaY: -120, clientX: 300, clientY: 200 });

    expect(onPan).not.toHaveBeenCalled();
    expect(onZoomBy).toHaveBeenCalledTimes(1);
    expect(onZoomBy.mock.calls[0][0]).toBeGreaterThan(1);
    expect(onZoomBy.mock.calls[0][1]).toEqual({ x: 300, y: 200 });
  });

  it("zooms on a pinch, which reaches the page as ctrl+wheel", () => {
    const onPan = vi.fn();
    const onZoomBy = vi.fn();
    render(<GestureHarness onPan={onPan} onZoomBy={onZoomBy} />);

    fireEvent.wheel(screen.getByTestId("canvas-shell"), {
      deltaY: -10,
      ctrlKey: true,
      clientX: 300,
      clientY: 200,
    });

    expect(onPan).not.toHaveBeenCalled();
    expect(onZoomBy).toHaveBeenCalledTimes(1);

    const [factor, point] = onZoomBy.mock.calls[0];
    expect(factor).toBeGreaterThan(1); // pinch out magnifies
    expect(point).toEqual({ x: 300, y: 200 });
  });

  it("zooms out on the opposite pinch, by the reciprocal factor", () => {
    const onZoomBy = vi.fn();
    render(<GestureHarness onZoomBy={onZoomBy} />);

    const shell = screen.getByTestId("canvas-shell");
    fireEvent.wheel(shell, { deltaY: -10, ctrlKey: true });
    fireEvent.wheel(shell, { deltaY: 10, ctrlKey: true });

    const [zoomIn] = onZoomBy.mock.calls[0];
    const [zoomOut] = onZoomBy.mock.calls[1];

    expect(zoomIn * zoomOut).toBeCloseTo(1, 10);
  });

  it("caps one wheel notch so a mouse cannot jump several octaves", () => {
    const onZoomBy = vi.fn();
    render(<GestureHarness onZoomBy={onZoomBy} />);

    const shell = screen.getByTestId("canvas-shell");
    // A mouse wheel reports far larger deltas than a trackpad pinch, and in
    // lines rather than pixels — both have to land in the same sane band.
    fireEvent.wheel(shell, { deltaY: 900, ctrlKey: true });
    fireEvent.wheel(shell, { deltaY: 3, deltaMode: 1, ctrlKey: true });

    for (const [factor] of onZoomBy.mock.calls) {
      expect(factor).toBeGreaterThan(0.7);
      expect(factor).toBeLessThan(1.4);
    }
  });

  it("moves a trackpad-sized delta enough to feel", () => {
    const onZoomBy = vi.fn();
    render(<GestureHarness onZoomBy={onZoomBy} />);

    // The input that actually matters: a macOS pinch emits a burst of deltas
    // around 1-5, so a rate tuned to a mouse's 120-unit notches makes a whole
    // gesture travel a couple of percent. One small delta should move a few
    // percent, and a burst of thirty should roughly triple.
    fireEvent.wheel(screen.getByTestId("canvas-shell"), { deltaY: -3, ctrlKey: true });

    const [factor] = onZoomBy.mock.calls[0];
    expect(factor).toBeGreaterThan(1.02);
    expect(factor ** 30).toBeGreaterThan(2.5);
  });

  it("normalizes small pixel pan deltas", () => {
    const onPan = vi.fn();
    render(<GestureHarness onPan={onPan} />);

    fireEvent.wheel(screen.getByTestId("canvas-shell"), { deltaY: 3 });

    expect(onPan).toHaveBeenCalledWith({ dx: -0, dy: -3 });
  });

  it("zooms line-mode mouse wheels rather than panning them", () => {
    const onPan = vi.fn();
    const onZoomBy = vi.fn();
    render(<GestureHarness onPan={onPan} onZoomBy={onZoomBy} />);

    fireEvent.wheel(screen.getByTestId("canvas-shell"), { deltaY: 3, deltaMode: 1 });

    expect(onPan).not.toHaveBeenCalled();
    expect(onZoomBy).toHaveBeenCalledTimes(1);
  });
});
