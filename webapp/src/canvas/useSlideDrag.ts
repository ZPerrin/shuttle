import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { SlideDefinition } from "../slides/types";
import { screenPointToCanvasPoint } from "./projection";
import type { Point, ViewportState } from "./viewport";
import { DRAG_START_THRESHOLD } from "../lib/dom";

type SlideDragOptions = {
  slides: SlideDefinition[];
  viewport: ViewportState;
  isEnabled: boolean;
  onDrop: (slideId: string, position: Point) => void;
};

type SlideDragState = {
  slideId: string;
  position: Point;
};

type DragCandidate = {
  pointerId: number;
  slideId: string;
  startScreen: Point;
  grabOffset: Point;
};

export function useSlideDrag({ slides, viewport, isEnabled, onDrop }: SlideDragOptions) {
  const [drag, setDrag] = useState<SlideDragState | null>(null);
  const candidateRef = useRef<DragCandidate | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    if (!isEnabled) {
      candidateRef.current = null;
      suppressClickRef.current = false;
      setDrag(null);
    }
  }, [isEnabled]);

  function positionForEvent(event: ReactPointerEvent<HTMLElement>, candidate: DragCandidate): Point {
    const canvasPoint = screenPointToCanvasPoint({
      viewport,
      point: { x: event.clientX, y: event.clientY },
    });

    return {
      x: canvasPoint.x - candidate.grabOffset.x,
      y: canvasPoint.y - candidate.grabOffset.y,
    };
  }

  /** Returns true when the pointer was claimed for a card gesture. */
  function onSlidePointerDown(event: ReactPointerEvent<HTMLElement>): boolean {
    if (!isEnabled || candidateRef.current || !(event.target instanceof Element)) {
      return false;
    }

    const slideId = event.target.closest<HTMLElement>("[data-slide-id]")?.dataset.slideId;
    const slide = slideId ? slides.find((candidate) => candidate.id === slideId) : undefined;

    if (!slideId || !slide) {
      return false;
    }

    const canvasPoint = screenPointToCanvasPoint({
      viewport,
      point: { x: event.clientX, y: event.clientY },
    });

    candidateRef.current = {
      pointerId: event.pointerId,
      slideId,
      startScreen: { x: event.clientX, y: event.clientY },
      grabOffset: { x: canvasPoint.x - slide.x, y: canvasPoint.y - slide.y },
    };

    return true;
  }

  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    const candidate = candidateRef.current;

    if (!candidate || candidate.pointerId !== event.pointerId) {
      return;
    }

    if (!drag) {
      const distance = Math.hypot(
        event.clientX - candidate.startScreen.x,
        event.clientY - candidate.startScreen.y,
      );

      if (distance < DRAG_START_THRESHOLD) {
        return;
      }

      // jsdom has no pointer capture; guard the whole pair.
      if (
        event.currentTarget instanceof HTMLElement &&
        typeof event.currentTarget.setPointerCapture === "function"
      ) {
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Capture is an enhancement; the drag works without it.
        }
      }
    }

    setDrag({ slideId: candidate.slideId, position: positionForEvent(event, candidate) });
  }

  function onPointerUp(event: ReactPointerEvent<HTMLElement>) {
    const candidate = candidateRef.current;

    if (!candidate || candidate.pointerId !== event.pointerId) {
      return;
    }

    candidateRef.current = null;

    if (drag) {
      suppressClickRef.current = true;
      // A captured drag can end with no synthetic click at all (pointerup is
      // retargeted to the captured element). The click, when it comes, fires
      // in this same task — disarm on the next tick so a stale flag can't
      // swallow a later, unrelated click.
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
      onDrop(drag.slideId, drag.position);
      setDrag(null);
    }
  }

  function onPointerCancel(event: ReactPointerEvent<HTMLElement>) {
    if (candidateRef.current && candidateRef.current.pointerId !== event.pointerId) {
      return;
    }

    candidateRef.current = null;
    setDrag(null);
  }

  /** True once, immediately after a drop — swallow the synthetic click. */
  function consumeClickSuppression(): boolean {
    const suppress = suppressClickRef.current;

    suppressClickRef.current = false;

    return suppress;
  }

  return { drag, onSlidePointerDown, onPointerMove, onPointerUp, onPointerCancel, consumeClickSuppression };
}
