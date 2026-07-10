import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { SceneDefinition } from "../scenes/types";
import type { Point, ViewportState } from "./viewport";
import { useSceneDrag } from "./useSceneDrag";

const scenes: SceneDefinition[] = [
  { id: "a", kind: "title", x: 100, y: 100, width: 960, height: 540, title: "a scene" },
];

function Probe({
  viewport,
  isEnabled,
  onDrop,
}: {
  viewport: ViewportState;
  isEnabled: boolean;
  onDrop: (sceneId: string, position: Point) => void;
}) {
  const drag = useSceneDrag({ scenes, viewport, isEnabled, onDrop });

  return (
    <div
      data-testid="surface"
      onPointerDown={(event) => {
        drag.onScenePointerDown(event);
      }}
      onPointerMove={drag.onPointerMove}
      onPointerUp={drag.onPointerUp}
      onPointerCancel={drag.onPointerCancel}
      onClick={(event) => {
        if (drag.consumeClickSuppression()) {
          event.stopPropagation();
        }
      }}
    >
      <div data-scene-id="a" data-testid="card-a" />
      <output data-testid="drag-state">
        {drag.drag ? `${drag.drag.sceneId}@${drag.drag.position.x},${drag.drag.position.y}` : "idle"}
      </output>
    </div>
  );
}

describe("useSceneDrag", () => {
  const viewport: ViewportState = { x: 0, y: 0, scale: 0.5 };

  it("stays idle under the drag threshold, then tracks in canvas coordinates", () => {
    const onDrop = vi.fn();
    render(<Probe viewport={viewport} isEnabled onDrop={onDrop} />);
    const card = screen.getByTestId("card-a");
    const state = screen.getByTestId("drag-state");

    // Pointer grabs at screen (60, 60) = canvas (120, 120); scene origin is
    // (100, 100), so the grab offset inside the card is (20, 20).
    fireEvent.pointerDown(card, { pointerId: 1, clientX: 60, clientY: 60 });
    fireEvent.pointerMove(card, { pointerId: 1, clientX: 62, clientY: 61 });
    expect(state).toHaveTextContent("idle");

    // Screen (160, 60) = canvas (320, 120); minus grab offset = (300, 100).
    fireEvent.pointerMove(card, { pointerId: 1, clientX: 160, clientY: 60 });
    expect(state).toHaveTextContent("a@300,100");

    fireEvent.pointerUp(card, { pointerId: 1, clientX: 160, clientY: 60 });
    expect(onDrop).toHaveBeenCalledWith("a", { x: 300, y: 100 });
    expect(state).toHaveTextContent("idle");
  });

  it("suppresses exactly one click after a completed drag", () => {
    const onDrop = vi.fn();
    render(<Probe viewport={viewport} isEnabled onDrop={onDrop} />);
    const card = screen.getByTestId("card-a");

    fireEvent.pointerDown(card, { pointerId: 1, clientX: 60, clientY: 60 });
    fireEvent.pointerMove(card, { pointerId: 1, clientX: 160, clientY: 60 });
    fireEvent.pointerUp(card, { pointerId: 1, clientX: 160, clientY: 60 });

    const outerClick = vi.fn();
    window.addEventListener("click", outerClick, { once: true });
    fireEvent.click(card);
    expect(outerClick).not.toHaveBeenCalled();

    window.addEventListener("click", outerClick, { once: true });
    fireEvent.click(card);
    expect(outerClick).toHaveBeenCalled();
  });

  it("does not leak suppression to later clicks when no synthetic click follows", async () => {
    // A captured drag can end with no synthetic click at all (pointerup is
    // retargeted); the armed flag must not survive to swallow a later click.
    const onDrop = vi.fn();
    render(<Probe viewport={viewport} isEnabled onDrop={onDrop} />);
    const card = screen.getByTestId("card-a");

    fireEvent.pointerDown(card, { pointerId: 1, clientX: 60, clientY: 60 });
    fireEvent.pointerMove(card, { pointerId: 1, clientX: 160, clientY: 60 });
    fireEvent.pointerUp(card, { pointerId: 1, clientX: 160, clientY: 60 });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const outerClick = vi.fn();
    window.addEventListener("click", outerClick, { once: true });
    fireEvent.click(card);
    expect(outerClick).toHaveBeenCalled();
  });

  it("claims nothing when disabled or off-card, and cancels cleanly", () => {
    const onDrop = vi.fn();
    const { rerender } = render(<Probe viewport={viewport} isEnabled={false} onDrop={onDrop} />);
    const card = screen.getByTestId("card-a");
    const state = screen.getByTestId("drag-state");

    fireEvent.pointerDown(card, { pointerId: 1, clientX: 60, clientY: 60 });
    fireEvent.pointerMove(card, { pointerId: 1, clientX: 160, clientY: 60 });
    expect(state).toHaveTextContent("idle");

    rerender(<Probe viewport={viewport} isEnabled onDrop={onDrop} />);
    fireEvent.pointerDown(screen.getByTestId("surface"), { pointerId: 2, clientX: 60, clientY: 60 });
    fireEvent.pointerMove(screen.getByTestId("surface"), { pointerId: 2, clientX: 160, clientY: 60 });
    expect(state).toHaveTextContent("idle");

    fireEvent.pointerDown(card, { pointerId: 3, clientX: 60, clientY: 60 });
    fireEvent.pointerMove(card, { pointerId: 3, clientX: 160, clientY: 60 });
    expect(state).not.toHaveTextContent("idle");
    fireEvent.pointerCancel(card, { pointerId: 3 });
    expect(state).toHaveTextContent("idle");
    expect(onDrop).not.toHaveBeenCalled();
  });
});
