import { useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { SceneDefinition } from "../scenes/types";
import { screenPointToCanvasPoint } from "../workbench/canvasModel";
import type { Point, ViewportState } from "./viewport";

// Matches useCanvasGestures: below this a press is a click, above it a drag.
const DRAG_START_THRESHOLD = 4;

type SceneDragOptions = {
  scenes: SceneDefinition[];
  viewport: ViewportState;
  isEnabled: boolean;
  onDrop: (sceneId: string, position: Point) => void;
};

type SceneDragState = {
  sceneId: string;
  position: Point;
};

type DragCandidate = {
  pointerId: number;
  sceneId: string;
  startScreen: Point;
  grabOffset: Point;
};

export function useSceneDrag({ scenes, viewport, isEnabled, onDrop }: SceneDragOptions) {
  const [drag, setDrag] = useState<SceneDragState | null>(null);
  const candidateRef = useRef<DragCandidate | null>(null);
  const suppressClickRef = useRef(false);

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
  function onScenePointerDown(event: ReactPointerEvent<HTMLElement>): boolean {
    if (!isEnabled || candidateRef.current || !(event.target instanceof Element)) {
      return false;
    }

    const sceneId = event.target.closest<HTMLElement>("[data-scene-id]")?.dataset.sceneId;
    const scene = sceneId ? scenes.find((candidate) => candidate.id === sceneId) : undefined;

    if (!sceneId || !scene) {
      return false;
    }

    const canvasPoint = screenPointToCanvasPoint({
      viewport,
      point: { x: event.clientX, y: event.clientY },
    });

    candidateRef.current = {
      pointerId: event.pointerId,
      sceneId,
      startScreen: { x: event.clientX, y: event.clientY },
      grabOffset: { x: canvasPoint.x - scene.x, y: canvasPoint.y - scene.y },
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

    setDrag({ sceneId: candidate.sceneId, position: positionForEvent(event, candidate) });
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
      onDrop(drag.sceneId, drag.position);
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

  return { drag, onScenePointerDown, onPointerMove, onPointerUp, onPointerCancel, consumeClickSuppression };
}
