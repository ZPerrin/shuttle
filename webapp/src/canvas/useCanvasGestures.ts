import { useEffect, useRef } from "react";
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from "react";
import type { ViewportActions } from "./useViewportController";
import { DRAG_START_THRESHOLD } from "../lib/dom";
import { isCanvasZoomWheel, pixelDelta, zoomFactorForDelta } from "./wheelGesture";

type GestureActions = Pick<ViewportActions, "pan" | "zoomBy">;

type DragPoint = {
  x: number;
  y: number;
};


export function useCanvasGestures(actions: GestureActions, isEnabled = true) {
  const activePointerIdRef = useRef<number | null>(null);
  const startPointRef = useRef<DragPoint | null>(null);
  const lastPointRef = useRef<DragPoint | null>(null);
  const isDraggingRef = useRef(false);
  const captureTargetRef = useRef<HTMLElement | null>(null);

  function capturePointer(target: HTMLElement, pointerId: number) {
    // jsdom has no pointer capture; the pan works without it.
    if (typeof target.hasPointerCapture !== "function") {
      return;
    }

    if (!target.hasPointerCapture(pointerId)) {
      target.setPointerCapture(pointerId);
    }

    captureTargetRef.current = target;
  }

  function clearPointerState(target?: EventTarget | null) {
    const captureTarget = captureTargetRef.current ?? (target instanceof HTMLElement ? target : null);

    if (
      captureTarget &&
      typeof captureTarget.hasPointerCapture === "function" &&
      activePointerIdRef.current !== null &&
      captureTarget.hasPointerCapture(activePointerIdRef.current)
    ) {
      captureTarget.releasePointerCapture(activePointerIdRef.current);
    }

    activePointerIdRef.current = null;
    startPointRef.current = null;
    lastPointRef.current = null;
    isDraggingRef.current = false;
    captureTargetRef.current = null;
  }

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (!isEnabled) {
      return;
    }

    activePointerIdRef.current = event.pointerId;
    const point = { x: event.clientX, y: event.clientY };

    startPointRef.current = point;
    lastPointRef.current = point;
    isDraggingRef.current = false;
    captureTargetRef.current = null;
  }

  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    if (!isEnabled) {
      return;
    }

    if (activePointerIdRef.current !== event.pointerId || !lastPointRef.current) {
      return;
    }

    const nextPoint = { x: event.clientX, y: event.clientY };
    const lastPoint = lastPointRef.current;

    if (!isDraggingRef.current) {
      const startPoint = startPointRef.current ?? lastPoint;
      const dragDistance = Math.hypot(nextPoint.x - startPoint.x, nextPoint.y - startPoint.y);

      if (dragDistance < DRAG_START_THRESHOLD) {
        lastPointRef.current = nextPoint;
        return;
      }

      isDraggingRef.current = true;
      capturePointer(event.currentTarget, event.pointerId);
    }

    actions.pan({
      dx: nextPoint.x - lastPoint.x,
      dy: nextPoint.y - lastPoint.y,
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
    if (!isEnabled) {
      return;
    }

    event.preventDefault();

    // Pinch/modified wheel zooms. A plain mouse-wheel notch also zooms, while
    // precise trackpad scroll gestures keep panning the canvas.
    if (isCanvasZoomWheel(event)) {
      actions.zoomBy(zoomFactorForDelta(pixelDelta(event.deltaY, event.deltaMode)), {
        x: event.clientX,
        y: event.clientY,
      });
      return;
    }

    // Scrolling down walks the camera down the canvas, so the content moves
    // up — the viewport offset moves against the delta.
    actions.pan({
      dx: -pixelDelta(event.deltaX, event.deltaMode),
      dy: -pixelDelta(event.deltaY, event.deltaMode),
    });
  }

  useEffect(() => {
    if (!isEnabled) {
      clearPointerState();
    }
  }, [isEnabled]);

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onWheel,
  };
}
