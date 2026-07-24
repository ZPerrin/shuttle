/**
 * dragPreview.ts — pure drag-outcome decision logic for the canvas: given a
 * dragged slide's live position, classify where the drop would land (reorder
 * within the chain, orphan off it, insert a framed slide into it, or a plain
 * free reposition) and derive the transient preview (re-seated siblings,
 * ghost slot, forming edge) shown while the drag is in flight. No React, no
 * DOM — Canvas.tsx supplies the reactive inputs and owns the memoization.
 */
import type { Point } from "./viewport";
import type { SlideDefinition } from "../slides/types";
import type { DeckLayoutMode } from "./deckLayout";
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
} from "./chainGeometry";
import { centerOfRect } from "../lib/dom";

export type DragState = { slideId: string; position: Point };

export type DragOutcome =
  | { mode: "reorder"; order: string[]; slots: RouteSlot[]; tension: number }
  | { mode: "orphaning"; tension: number }
  | { mode: "inserting"; index: number }
  | { mode: "free" };

export type GhostSlot = { x: number; y: number; width: number; height: number };

export type DragPreview = {
  slides: SlideDefinition[];
  chainSlideIds: string[];
  tension: number;
  ghostSlot: GhostSlot | null;
  formingSlideId: string | undefined;
};

type ClassifyDragInput = {
  slides: SlideDefinition[];
  drag: DragState;
  routedSlideIds: string[];
  framedSlideIds: string[];
};

/**
 * Where a drag would land, from geometry alone: within the tether a routed
 * card reorders and a framed orphan splices in; beyond it a routed card
 * breaks loose and anything else is a plain reposition.
 */
export function classifyDrag({
  slides,
  drag,
  routedSlideIds,
  framedSlideIds,
}: ClassifyDragInput): DragOutcome {
  const dragged = slides.find((slide) => slide.id === drag.slideId);

  if (!dragged) {
    return { mode: "free" };
  }

  const draggedCenter = centerOfRect({ ...dragged, x: drag.position.x, y: drag.position.y });
  const isRouted = routedSlideIds.includes(drag.slideId);
  const slidesById = new Map(slides.map((slide) => [slide.id, slide]));
  const otherCenters = routedSlideIds
    .filter((slideId) => slideId !== drag.slideId)
    .flatMap((slideId) => {
      const slide = slidesById.get(slideId);

      return slide ? [centerOfRect(slide)] : [];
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

  if (framedSlideIds.includes(drag.slideId) && withinTether) {
    return {
      mode: "inserting",
      index: chainInsertionIndex({ centers: otherCenters, position: draggedCenter }),
    };
  }

  return { mode: "free" };
}

type PreviewForDragInput = {
  slides: SlideDefinition[];
  drag: DragState | null;
  routedSlideIds: string[];
  framedSlideIds: string[];
  layoutModeForSlide: (slideId: string) => DeckLayoutMode;
};

/**
 * Transient drag preview: the dragged card tracks the pointer while the
 * chain previews the drop outcome — siblings re-seat for a reorder, the
 * chain seals when a card is pulled past the tether, forming edges preview
 * a splice. Committed state is untouched until the drop.
 */
export function previewForDrag({
  slides,
  drag,
  routedSlideIds,
  framedSlideIds,
  layoutModeForSlide,
}: PreviewForDragInput): DragPreview {
  if (!drag) {
    return {
      slides,
      chainSlideIds: routedSlideIds,
      tension: 0,
      ghostSlot: null,
      formingSlideId: undefined,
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

  const outcome = classifyDrag({ slides, drag, routedSlideIds, framedSlideIds });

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
}
