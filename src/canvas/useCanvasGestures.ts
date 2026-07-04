import { useRef } from "react";
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from "react";
import type { ViewportActions } from "./useViewportController";

type GestureActions = Pick<ViewportActions, "pan" | "zoom">;

type DragPoint = {
  x: number;
  y: number;
};

export function useCanvasGestures(actions: GestureActions) {
  const activePointerIdRef = useRef<number | null>(null);
  const lastPointRef = useRef<DragPoint | null>(null);

  function clearPointerState(target?: EventTarget | null) {
    if (target instanceof Element && activePointerIdRef.current !== null && target.hasPointerCapture(activePointerIdRef.current)) {
      target.releasePointerCapture(activePointerIdRef.current);
    }

    activePointerIdRef.current = null;
    lastPointRef.current = null;
  }

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    activePointerIdRef.current = event.pointerId;
    lastPointRef.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    if (activePointerIdRef.current !== event.pointerId || !lastPointRef.current) {
      return;
    }

    const nextPoint = { x: event.clientX, y: event.clientY };

    actions.pan({
      dx: nextPoint.x - lastPointRef.current.x,
      dy: nextPoint.y - lastPointRef.current.y,
    });

    lastPointRef.current = nextPoint;
  }

  function onPointerUp(event: ReactPointerEvent<HTMLElement>) {
    clearPointerState(event.currentTarget);
  }

  function onPointerCancel(event: ReactPointerEvent<HTMLElement>) {
    clearPointerState(event.currentTarget);
  }

  function onWheel(event: ReactWheelEvent<HTMLElement>) {
    event.preventDefault();

    actions.zoom(event.deltaY < 0 ? "in" : "out", {
      x: event.clientX,
      y: event.clientY,
    });
  }

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onWheel,
  };
}
