import { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  CSSProperties,
  ForwardedRef,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import type { Point, ViewportState } from "./viewport";
import type { SlideDefinition } from "../slides/types";
import { type ViewportActions } from "./useViewportController";
import type { DeckLayoutMode } from "./deckLayout";
import type { ViewportFrame } from "./frames";
import { type ChainNode } from "./chainGeometry";
import { classifyDrag, previewForDrag } from "./dragPreview";
import { useCanvasGestures } from "./useCanvasGestures";
import { attachPinchGestures } from "./wheelGesture";
import { useSlideDrag } from "./useSlideDrag";
import { RouteGraph } from "./RouteGraph";
import { DomSlideRenderer } from "../renderers/DomSlideRenderer";
import { useCanvasSlideVisibility } from "./slideVisibility";

type CanvasProps = {
  slides: SlideDefinition[];
  viewport: ViewportState;
  gestureActions: Pick<ViewportActions, "pan" | "zoomBy">;
  activeSlideId?: string;
  activeDeckId?: string;
  framedSlideIds?: string[];
  deckLayoutMode?: DeckLayoutMode;
  expandedDeckId?: string | null;
  focusedDeckId?: string | null;
  settlingDeckId?: string | null;
  onDeckSettleEnd?: (deckId: string) => void;
  onSlideClick?: (slideId: string) => void;
  onDeckHover?: (deckId: string | null) => void;
  onDeckActivate?: (deckId: string) => void;
  /** Track the cursor position (screen px) — where a newly created slide lands. */
  onPointerTrack?: (point: { x: number; y: number }) => void;
  frames?: ViewportFrame[];
  routeFrameIds?: string[];
  onDeckReorder?: (orderedSlideIds: string[]) => void;
  onOrphanSlide?: (slideId: string, position: Point) => void;
  onInsertSlide?: (slideId: string, index: number, position: Point) => void;
  onSlideReposition?: (slideId: string, position: Point) => void;
  isActive?: boolean;
};

const INTERACTIVE_SLIDE_TARGET =
  'a, button, input, select, textarea, label, [contenteditable="true"], [role="button"], [role="link"], [role="slider"]';

function CanvasComponent({
  slides,
  viewport,
  gestureActions,
  activeSlideId,
  activeDeckId,
  framedSlideIds,
  deckLayoutMode = "free",
  expandedDeckId,
  focusedDeckId,
  settlingDeckId,
  onDeckSettleEnd,
  onSlideClick,
  onDeckHover,
  onDeckActivate,
  onPointerTrack,
  frames = [],
  routeFrameIds = [],
  onDeckReorder,
  onOrphanSlide,
  onInsertSlide,
  onSlideReposition,
  isActive = true,
}: CanvasProps, forwardedRef: ForwardedRef<HTMLElement>) {
  const gestureHandlers = useCanvasGestures(gestureActions, isActive);
  const shellRef = useRef<HTMLElement | null>(null);
  const [focusGraceSlideId, setFocusGraceSlideId] = useState<string | null>(null);
  const pointerGraceByIdRef = useRef(new Map<number, string>());
  const [pointerGraceSlideIds, setPointerGraceSlideIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  // The gesture listener registers once; read the actions through a ref so it
  // always calls the current ones.
  const gestureActionsRef = useRef(gestureActions);
  gestureActionsRef.current = gestureActions;
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const setShellRef = useCallback(
    (node: HTMLElement | null) => {
      shellRef.current = node;

      if (typeof forwardedRef === "function") {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    },
    [forwardedRef],
  );

  // React delegates `onWheel` through a root listener it registers as PASSIVE,
  // where preventDefault is a silent no-op — so the browser would keep its own
  // wheel defaults (page scroll, and page zoom on a pinch) while the canvas
  // panned or zoomed underneath. `touch-action` can't cover it either: a
  // trackpad gesture reaches the page as a wheel event, not a touch. One
  // non-passive native listener alongside the React handler is what actually
  // claims the gesture.
  useEffect(() => {
    const shell = shellRef.current;

    if (!shell) {
      return;
    }

    const claimWheel = (event: WheelEvent) => {
      if (isActiveRef.current) {
        event.preventDefault();
      }
    };

    shell.addEventListener("wheel", claimWheel, { passive: false });

    // Safari's own pinch events, which must be both claimed and driven — see
    // attachPinchGestures. They run alongside the wheel handler, never
    // instead of it.
    const releasePinch = attachPinchGestures(shell, (factor, point) => {
      if (isActiveRef.current) {
        gestureActionsRef.current.zoomBy(factor, point);
      }
    });

    return () => {
      shell.removeEventListener("wheel", claimWheel);
      releasePinch();
    };
  }, []);
  const hasComposedDecks = slides.some((slide) => slide.deckId);
  const routedSlideIds = useMemo(() => {
    const framesById = new Map(frames.map((frame) => [frame.id, frame]));
    const slidesById = new Map(slides.map((slide) => [slide.id, slide]));
    const allRoutedSlideIds = routeFrameIds.flatMap(
      (frameId) => framesById.get(frameId)?.slideId ?? [],
    );

    if (!hasComposedDecks) {
      return allRoutedSlideIds;
    }

    if (!expandedDeckId) {
      return [];
    }

    return allRoutedSlideIds.filter(
      (slideId) => slidesById.get(slideId)?.deckId === expandedDeckId,
    );
  }, [expandedDeckId, frames, hasComposedDecks, routeFrameIds, slides]);
  // Slide ids that currently have a frame — distinct from the `framedSlideIds`
  // prop, which is presentation-route highlighting passed through to the renderer.
  const frameSlideIds = useMemo(() => {
    return frames.map((frame) => frame.slideId);
  }, [frames]);

  const layoutModeForSlide = useCallback(
    (slideId: string): DeckLayoutMode => {
      const slide = slides.find((candidate) => candidate.id === slideId);

      if (!slide?.deckId) {
        return deckLayoutMode;
      }

      return expandedDeckId === slide.deckId ? "unstacked" : "stack";
    },
    [slides, deckLayoutMode, expandedDeckId],
  );

  const slideDrag = useSlideDrag({
    slides,
    viewport,
    isEnabled: isActive,
    onDrop: (slideId, position) => {
      if (layoutModeForSlide(slideId) === "stack") {
        onSlideReposition?.(slideId, position);
        return;
      }

      const outcome = classifyDrag({
        slides,
        drag: { slideId, position },
        routedSlideIds,
        framedSlideIds: frameSlideIds,
      });

      if (outcome.mode === "reorder") {
        onDeckReorder?.(outcome.order);
        return;
      }

      if (outcome.mode === "orphaning") {
        onOrphanSlide?.(slideId, position);
        return;
      }

      if (outcome.mode === "inserting") {
        onInsertSlide?.(slideId, outcome.index, position);
        return;
      }

      onSlideReposition?.(slideId, position);
    },
  });
  const layoutSignature = useMemo(
    () =>
      [
        deckLayoutMode,
        expandedDeckId ?? "",
        slideDrag.drag?.slideId ?? "",
        slides.map((slide) => `${slide.id}:${slide.x}:${slide.y}:${slide.width}:${slide.height}`).join("|"),
      ].join("/"),
    [deckLayoutMode, expandedDeckId, slideDrag.drag?.slideId, slides],
  );
  const visibilityBySlideId = useCanvasSlideVisibility({
    rootRef: shellRef,
    viewport,
    layoutSignature,
  });
  const visibilityGraceSlideIds = useMemo(() => {
    const grace = new Set(pointerGraceSlideIds);

    if (focusGraceSlideId) {
      grace.add(focusGraceSlideId);
    }
    if (slideDrag.drag?.slideId) {
      grace.add(slideDrag.drag.slideId);
    }

    return grace;
  }, [focusGraceSlideId, pointerGraceSlideIds, slideDrag.drag?.slideId]);

  const updatePointerGrace = useCallback(() => {
    setPointerGraceSlideIds(new Set(pointerGraceByIdRef.current.values()));
  }, []);
  const claimPointerGrace = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const slideId =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>("[data-slide-id]")?.dataset.slideId
          : undefined;

      if (slideId) {
        pointerGraceByIdRef.current.set(event.pointerId, slideId);
        updatePointerGrace();
      }
    },
    [updatePointerGrace],
  );
  const releasePointerGrace = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (pointerGraceByIdRef.current.delete(event.pointerId)) {
        updatePointerGrace();
      }
    },
    [updatePointerGrace],
  );

  useEffect(() => {
    if (!isActive && pointerGraceByIdRef.current.size > 0) {
      pointerGraceByIdRef.current.clear();
      setPointerGraceSlideIds(new Set());
    }
  }, [isActive]);

  // Transient drag preview: the dragged card tracks the pointer while the
  // chain previews the drop outcome — siblings re-seat for a reorder, the
  // chain seals when a card is pulled past the tether, forming edges preview
  // a splice. Committed state is untouched until the drop. Decision logic
  // lives in dragPreview.ts (pure, unit-pinned per outcome mode); this memo
  // only supplies the reactive inputs.
  const preview = useMemo(
    () =>
      previewForDrag({
        slides,
        drag: slideDrag.drag,
        routedSlideIds,
        framedSlideIds: frameSlideIds,
        layoutModeForSlide,
      }),
    [slides, slideDrag.drag, routedSlideIds, frameSlideIds, layoutModeForSlide],
  );

  const chainNodes = useMemo(() => {
    const slidesById = new Map(preview.slides.map((slide) => [slide.id, slide]));

    return preview.chainSlideIds.flatMap((slideId) => {
      const slide = slidesById.get(slideId);

      return slide
        ? [{ slideId: slide.id, x: slide.x, y: slide.y, width: slide.width, height: slide.height }]
        : [];
    }) satisfies ChainNode[];
  }, [preview]);

  function notePoint(event: ReactMouseEvent<HTMLElement> | ReactPointerEvent<HTMLElement>) {
    if (!isActive) {
      return;
    }

    onPointerTrack?.({
      x: event.clientX,
      y: event.clientY,
    });
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (!isActive) {
      return;
    }

    notePoint(event);
    claimPointerGrace(event);

    if (event.target instanceof Element) {
      const deckId = event.target.closest<HTMLElement>("[data-deck-id]")?.dataset.deckId;

      if (deckId) {
        onDeckActivate?.(deckId);
      }
    }

    if (slideDrag.onSlidePointerDown(event)) {
      return;
    }

    gestureHandlers.onPointerDown(event);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLElement>) {
    if (!isActive) {
      return;
    }

    notePoint(event);
    const deckId = event.target instanceof Element
      ? event.target.closest<HTMLElement>("[data-deck-id]")?.dataset.deckId
      : undefined;

    onDeckHover?.(deckId ?? null);
    slideDrag.onPointerMove(event);
    // Unclaimed pointers still pan: the gesture hook only tracks pointers it
    // saw go down, so forwarding is safe either way.
    gestureHandlers.onPointerMove(event);
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLElement>) {
    if (!isActive) {
      return;
    }

    slideDrag.onPointerUp(event);
    gestureHandlers.onPointerUp(event);
    releasePointerGrace(event);
  }

  function handlePointerCancel(event: ReactPointerEvent<HTMLElement>) {
    if (!isActive) {
      return;
    }

    slideDrag.onPointerCancel(event);
    gestureHandlers.onPointerCancel(event);
    releasePointerGrace(event);
  }

  function handleClick(event: ReactMouseEvent<HTMLElement>) {
    if (!isActive) {
      return;
    }

    notePoint(event);

    if (slideDrag.consumeClickSuppression()) {
      return;
    }

    if (!(event.target instanceof Element)) {
      return;
    }

    // A non-interactive part of a card opens the presentation scene at every scale band.
    // Embedded controls keep their native behavior, while slide dragging
    // remains independently gated to the zoomed-out map above.
    if (event.target.closest(INTERACTIVE_SLIDE_TARGET)) {
      return;
    }

    const slideElement = event.target.closest<HTMLElement>("[data-slide-id]");
    const slideId = slideElement?.dataset.slideId;

    if (slideId) {
      const deckId = slideElement?.dataset.deckId;

      if (deckId) {
        onDeckActivate?.(deckId);
      }
      onSlideClick?.(slideId);
    }
  }

  return (
    <section
      ref={setShellRef}
      className="canvas-shell"
      aria-label="Infinite canvas"
      aria-hidden={isActive ? undefined : true}
      inert={isActive ? undefined : true}
      tabIndex={-1}
      onWheel={gestureHandlers.onWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={releasePointerGrace}
      onFocusCapture={(event) => {
        const slideId =
          event.target instanceof Element
            ? event.target.closest<HTMLElement>("[data-slide-id]")?.dataset.slideId
            : undefined;

        setFocusGraceSlideId(slideId ?? null);
      }}
      onBlurCapture={() => {
        queueMicrotask(() => {
          const activeElement = document.activeElement;
          const slideId =
            activeElement instanceof Element
              ? activeElement.closest<HTMLElement>("[data-slide-id]")?.dataset.slideId
              : undefined;

          setFocusGraceSlideId(slideId ?? null);
        });
      }}
      onPointerLeave={() => {
        if (isActive) {
          onDeckHover?.(null);
        }
      }}
      onMouseMove={notePoint}
      onClick={handleClick}
    >
      <div
        className="canvas-plane"
        style={{
          transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.scale})`,
        } as CSSProperties}
      >
        {/* Under the expanded deck; collapsed neighboring decks stay isolated. */}
        {chainNodes.length > 1 && (
          hasComposedDecks ? Boolean(expandedDeckId) : deckLayoutMode !== "stack"
        ) ? (
          <RouteGraph
            nodes={chainNodes}
            scale={viewport.scale}
            activeSlideId={activeSlideId}
            animateChanges={!slideDrag.drag}
            draggedSlideId={slideDrag.drag?.slideId}
            tension={preview.tension}
            formingSlideId={preview.formingSlideId}
            ghostSlot={preview.ghostSlot}
          />
        ) : null}
        <DomSlideRenderer
          slides={preview.slides}
          activeSlideId={activeSlideId}
          activeDeckId={activeDeckId}
          framedSlideIds={framedSlideIds}
          deckLayoutMode={deckLayoutMode}
          expandedDeckId={expandedDeckId}
          focusedDeckId={focusedDeckId}
          settlingDeckId={settlingDeckId}
          onDeckSettleEnd={onDeckSettleEnd}
          draggingSlideId={slideDrag.drag?.slideId}
          routedSlideIds={routedSlideIds}
          isSceneActive={isActive}
          visibilityBySlideId={visibilityBySlideId}
          visibilityGraceSlideIds={visibilityGraceSlideIds}
        />
      </div>
    </section>
  );
}

export const Canvas = forwardRef(CanvasComponent);
