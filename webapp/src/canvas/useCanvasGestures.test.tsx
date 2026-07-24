import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useCanvasGestures } from "./useCanvasGestures";

type GestureHarnessProps = {
  onPan: (delta: { dx: number; dy: number }) => void;
};

function GestureHarness({ onPan }: GestureHarnessProps) {
  const handlers = useCanvasGestures({
    pan: onPan,
    zoom: vi.fn(),
  });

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
});
