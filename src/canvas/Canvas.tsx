import { useMemo } from "react";
import type {
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import type { Point, ViewportState } from "./viewport";
import type { SlideDefinition } from "../slides/types";
import { type ViewportActions } from "./useViewportController";
import type { DeckLayoutMode } from "./deckLayout";
import type { ViewportFrame } from "./frames";
import {
  previewDeckOrder,
  reseatSlidesForOrder,
  routeSlotsForSlides,
  type RouteSlot,
} from "./slideRoute";
import {
  CHAIN_TETHER_RADIUS,
  chainInsertionIndex,
  distanceToNearestCenter,
  type ChainNode,
} from "./chainGeometry";
import { useCanvasGestures } from "./useCanvasGestures";
import { useSlideDrag } from "./useSlideDrag";
import { RouteGraph } from "./RouteGraph";
import { DomSlideRenderer } from "../renderers/DomSlideRenderer";

type CanvasProps = {
  slides: SlideDefinition[];
  viewport: ViewportState;
  gestureActions: Pick<ViewportActions, "pan" | "zoom">;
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
};

type DragClassification =
  | { mode: "reorder"; order: string[]; slots: RouteSlot[]; tension: number }
  | { mode: "orphaning"; tension: number }
  | { mode: "inserting"; index: number }
  | { mode: "free" };

const INTERACTIVE_SLIDE_TARGET =
  'a, button, input, select, textarea, label, [contenteditable="true"], [role="button"], [role="link"], [role="slider"]';

export function Canvas({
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
}: CanvasProps) {
  const gestureHandlers = useCanvasGestures(gestureActions);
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
  const framedSlideIdSet = useMemo(() => {
    return new Set(frames.map((frame) => frame.slideId));
  }, [frames]);

  function layoutModeForSlide(slideId: string): DeckLayoutMode {
    const slide = slides.find((candidate) => candidate.id === slideId);

    if (!slide?.deckId) {
      return deckLayoutMode;
    }

    return expandedDeckId === slide.deckId ? "unstacked" : "stack";
  }

  /**
   * Where a drag would land, from geometry alone: within the tether a routed
   * card reorders and a framed orphan splices in; beyond it a routed card
   * breaks loose and anything else is a plain reposition.
   */
  function classifyDrag(drag: { slideId: string; position: Point }): DragClassification {
    const dragged = slides.find((slide) => slide.id === drag.slideId);

    if (!dragged) {
      return { mode: "free" };
    }

    const draggedCenter = {
      x: drag.position.x + dragged.width / 2,
      y: drag.position.y + dragged.height / 2,
    };
    const isRouted = routedSlideIds.includes(drag.slideId);
    const slidesById = new Map(slides.map((slide) => [slide.id, slide]));
    const otherCenters = routedSlideIds
      .filter((slideId) => slideId !== drag.slideId)
      .flatMap((slideId) => {
        const slide = slidesById.get(slideId);

        return slide ? [{ x: slide.x + slide.width / 2, y: slide.y + slide.height / 2 }] : [];
      });
    const distance = distanceToNearestCenter({ centers: otherCenters, position: draggedCenter });
    const withinTether = distance <= CHAIN_TETHER_RADIUS;

    if (isRouted && withinTether) {
      const slots = routeSlotsForSlides({ slides, routeSlideIds: routedSlideIds });

      return {
        mode: "reorder",
        order: previewDeckOrder({ slots, draggedSlideId: drag.slideId, dragPosition: drag.position }),
        slots,
        tension: Math.max(0, Math.min(1, distance / CHAIN_TETHER_RADIUS)),
      };
    }

    if (isRouted) {
      return { mode: "orphaning", tension: 1 };
    }

    if (framedSlideIdSet.has(drag.slideId) && withinTether) {
      return {
        mode: "inserting",
        index: chainInsertionIndex({ centers: otherCenters, position: draggedCenter }),
      };
    }

    return { mode: "free" };
  }

  const slideDrag = useSlideDrag({
    slides,
    viewport,
    isEnabled: true,
    onDrop: (slideId, position) => {
      if (layoutModeForSlide(slideId) === "stack") {
        onSlideReposition?.(slideId, position);
        return;
      }

      const outcome = classifyDrag({ slideId, position });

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

  // Transient drag preview: the dragged card tracks the pointer while the
  // chain previews the drop outcome — siblings re-seat for a reorder, the
  // chain seals when a card is pulled past the tether, forming edges preview
  // a splice. Committed state is untouched until the drop.
  const preview = useMemo(() => {
    const drag = slideDrag.drag;

    if (!drag) {
      return {
        slides,
        chainSlideIds: routedSlideIds,
        tension: 0,
        ghostSlot: null as { x: number; y: number; width: number; height: number } | null,
        formingSlideId: undefined as string | undefined,
      };
    }

    const withDragOverride = (list: SlideDefinition[]) =>
      list.map((slide) =>
        slide.id === drag.slideId ? { ...slide, x: drag.position.x, y: drag.position.y } : slide,
      );

    if (layoutModeForSlide(drag.slideId) === "stack") {
      const draggedSlide = slides.find((slide) => slide.id === drag.slideId);
      const delta = draggedSlide
        ? {
            x: drag.position.x - draggedSlide.x,
            y: drag.position.y - draggedSlide.y,
          }
        : { x: 0, y: 0 };

      return {
        // A collapsed deck is one draggable object. Preserve every card's
        // relative stack offset during the transient preview so coordinate-
        // based lead selection cannot promote a buried card mid-drag.
        slides: slides.map((slide) =>
          slide.deckId === draggedSlide?.deckId
            ? { ...slide, x: slide.x + delta.x, y: slide.y + delta.y }
            : slide,
        ),
        chainSlideIds: routedSlideIds,
        tension: 0,
        ghostSlot: null,
        formingSlideId: undefined,
      };
    }

    const outcome = classifyDrag(drag);

    if (outcome.mode === "reorder") {
      const seated = reseatSlidesForOrder({
        slides,
        slots: outcome.slots,
        orderedSlideIds: outcome.order,
      });
      const dragged = slides.find((slide) => slide.id === drag.slideId);
      const ghost = outcome.slots[outcome.order.indexOf(drag.slideId)];

      return {
        slides: withDragOverride(seated),
        chainSlideIds: outcome.order,
        tension: outcome.tension,
        ghostSlot:
          ghost && dragged
            ? { x: ghost.x, y: ghost.y, width: dragged.width, height: dragged.height }
            : null,
        formingSlideId: undefined,
      };
    }

    if (outcome.mode === "orphaning") {
      const remaining = routedSlideIds.filter((slideId) => slideId !== drag.slideId);
      const slots = routeSlotsForSlides({ slides, routeSlideIds: routedSlideIds });
      const seated = reseatSlidesForOrder({ slides, slots, orderedSlideIds: remaining });

      return {
        slides: withDragOverride(seated),
        chainSlideIds: remaining,
        tension: outcome.tension,
        ghostSlot: null,
        formingSlideId: undefined,
      };
    }

    if (outcome.mode === "inserting") {
      const chain = [...routedSlideIds];

      chain.splice(outcome.index, 0, drag.slideId);

      return {
        slides: withDragOverride(slides),
        chainSlideIds: chain,
        tension: 0,
        ghostSlot: null,
        formingSlideId: drag.slideId,
      };
    }

    return {
      slides: withDragOverride(slides),
      chainSlideIds: routedSlideIds,
      tension: 0,
      ghostSlot: null,
      formingSlideId: undefined,
    };
    // classifyDrag reads only values already listed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    deckLayoutMode,
    expandedDeckId,
    frames,
    routeFrameIds,
    routedSlideIds,
    slideDrag.drag,
    slides,
  ]);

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
    onPointerTrack?.({
      x: event.clientX,
      y: event.clientY,
    });
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLElement>) {
    notePoint(event);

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
    slideDrag.onPointerUp(event);
    gestureHandlers.onPointerUp(event);
  }

  function handlePointerCancel(event: ReactPointerEvent<HTMLElement>) {
    slideDrag.onPointerCancel(event);
    gestureHandlers.onPointerCancel(event);
  }

  function handleClick(event: ReactMouseEvent<HTMLElement>) {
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
      className="canvas-shell"
      aria-label="Infinite canvas"
      onWheel={gestureHandlers.onWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={() => onDeckHover?.(null)}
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
        />
      </div>
    </section>
  );
}
