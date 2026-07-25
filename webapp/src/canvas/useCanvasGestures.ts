import { useRef } from "react";
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from "react";
import type { ViewportActions } from "./useViewportController";
import { DRAG_START_THRESHOLD } from "../lib/dom";

type GestureActions = Pick<ViewportActions, "pan" | "zoomBy">;

type DragPoint = {
  x: number;
  y: number;
};

/**
 * Wheel deltas arrive in one of three units (`deltaMode`): pixels from a
 * trackpad, lines from most mouse wheels, pages from a few. Normalize to
 * pixels so one gesture doesn't travel 16x further than another.
 */
const LINE_DELTA_PX = 16;
const PAGE_DELTA_PX = 400;

function pixelDelta(value: number, deltaMode: number): number {
  if (deltaMode === 1) {
    return value * LINE_DELTA_PX;
  }

  if (deltaMode === 2) {
    return value * PAGE_DELTA_PX;
  }

  return value;
}

/**
 * A pinch reports many small deltas; a mouse wheel held with Ctrl reports a
 * few large ones. Cap the per-event travel before the exponent so one mouse
 * notch can't jump several octaves, then read it as a multiplier — zoom is
 * multiplicative, so an exponential keeps the gesture's feel constant at
 * every scale.
 */
const ZOOM_DELTA_CAP = 60;
const ZOOM_SENSITIVITY = 0.005;

function zoomFactorForDelta(deltaY: number): number {
  const capped = Math.max(-ZOOM_DELTA_CAP, Math.min(ZOOM_DELTA_CAP, deltaY));

  return Math.exp(-capped * ZOOM_SENSITIVITY);
}

export function useCanvasGestures(actions: GestureActions) {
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
    activePointerIdRef.current = event.pointerId;
    const point = { x: event.clientX, y: event.clientY };

    startPointRef.current = point;
    lastPointRef.current = point;
    isDraggingRef.current = false;
    captureTargetRef.current = null;
  }

  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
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
    event.preventDefault();

    // A trackpad PINCH reaches the page as a wheel event with ctrlKey set —
    // the browser synthesizes the modifier, so a pinch and a real Ctrl+wheel
    // are indistinguishable by design and both mean zoom. Everything else is
    // a two-finger scroll, which every other canvas tool pans with.
    if (event.ctrlKey || event.metaKey) {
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

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onWheel,
  };
}
