import type { Point } from "./viewport";
import type { SlideDefinition } from "../slides/types";

export function appendFrameToRoute(routeFrameIds: string[], frameId: string): string[] {
  if (routeFrameIds.includes(frameId)) {
    return routeFrameIds;
  }

  return [...routeFrameIds, frameId];
}

export function moveFrameInRoute(
  routeFrameIds: string[],
  frameId: string,
  direction: -1 | 1,
): string[] {
  const index = routeFrameIds.indexOf(frameId);
  const nextIndex = index + direction;

  if (index === -1 || nextIndex < 0 || nextIndex >= routeFrameIds.length) {
    return routeFrameIds;
  }

  const next = [...routeFrameIds];
  next[index] = next[nextIndex];
  next[nextIndex] = frameId;

  return next;
}

export function removeFrameFromRoute(routeFrameIds: string[], frameId: string): string[] {
  if (!routeFrameIds.includes(frameId)) {
    return routeFrameIds;
  }

  return routeFrameIds.filter((id) => id !== frameId);
}

export function insertFrameInRoute(
  routeFrameIds: string[],
  frameId: string,
  index: number,
): string[] {
  if (routeFrameIds.includes(frameId)) {
    return routeFrameIds;
  }

  const clamped = Math.max(0, Math.min(index, routeFrameIds.length));

  return [...routeFrameIds.slice(0, clamped), frameId, ...routeFrameIds.slice(clamped)];
}

/**
 * Where the active route index lands after removing a stop: unaffected when
 * the removal was later, shifted when earlier, clamped to the next survivor
 * when the active stop itself was removed.
 */
export function routeIndexAfterRemoval(
  removedIndex: number,
  activeIndex: number,
  nextLength: number,
): number {
  if (removedIndex > activeIndex) {
    return activeIndex;
  }

  if (removedIndex < activeIndex) {
    return activeIndex - 1;
  }

  return Math.max(0, Math.min(activeIndex, nextLength - 1));
}

/**
 * Swap a deck's contiguous-by-membership frame group inside the route for a
 * reordered group, preserving every non-member stop's position. Members no
 * longer present are dropped; extra members land after the group's last slot.
 */
export function replaceFrameGroupInRoute(
  routeFrameIds: string[],
  currentGroupFrameIds: string[],
  nextGroupFrameIds: string[],
): string[] {
  if (currentGroupFrameIds.length === 0) {
    return [...routeFrameIds, ...nextGroupFrameIds];
  }

  const currentSet = new Set(currentGroupFrameIds);
  const lastGroupIndex = Math.max(...currentGroupFrameIds.map((frameId) => routeFrameIds.indexOf(frameId)));
  const next: string[] = [];
  let replacementIndex = 0;

  routeFrameIds.forEach((frameId, index) => {
    if (!currentSet.has(frameId)) {
      next.push(frameId);
      return;
    }

    if (replacementIndex < nextGroupFrameIds.length) {
      next.push(nextGroupFrameIds[replacementIndex]);
      replacementIndex += 1;
    }

    if (index === lastGroupIndex) {
      next.push(...nextGroupFrameIds.slice(replacementIndex));
    }
  });

  return next;
}

export type RouteSlot = {
  slideId: string;
  x: number;
  y: number;
};

type RouteSlotsForSlidesOptions = {
  slides: SlideDefinition[];
  routeSlideIds: string[];
};

type PreviewDeckOrderOptions = {
  slots: RouteSlot[];
  draggedSlideId: string;
  dragPosition: Point;
};

type ReseatSlidesForOrderOptions = {
  slides: SlideDefinition[];
  slots: RouteSlot[];
  orderedSlideIds: string[];
};

/**
 * Slots are the deck's stable geometry: the positions of routed slides,
 * indexed by route order. Reordering permutes which slide occupies which
 * slot; the slot set itself never moves.
 */
export function routeSlotsForSlides({ slides, routeSlideIds }: RouteSlotsForSlidesOptions): RouteSlot[] {
  const slidesById = new Map(slides.map((slide) => [slide.id, slide]));

  return routeSlideIds.flatMap((slideId) => {
    const slide = slidesById.get(slideId);

    return slide ? [{ slideId, x: slide.x, y: slide.y }] : [];
  });
}

/**
 * Order by x (y tiebreak) with the dragged slide at its live position.
 * Deck slot constellations are x-monotonic today, so x-order equals route
 * order; revisit the projection when decks stop being row-ish.
 */
export function previewDeckOrder({ slots, draggedSlideId, dragPosition }: PreviewDeckOrderOptions): string[] {
  if (!slots.some((slot) => slot.slideId === draggedSlideId)) {
    return slots.map((slot) => slot.slideId);
  }

  return slots
    .map((slot) =>
      slot.slideId === draggedSlideId
        ? { slideId: slot.slideId, x: dragPosition.x, y: dragPosition.y }
        : slot,
    )
    .sort((first, second) => first.x - second.x || first.y - second.y)
    .map((entry) => entry.slideId);
}

export function reseatSlidesForOrder({ slides, slots, orderedSlideIds }: ReseatSlidesForOrderOptions): SlideDefinition[] {
  const slotBySlideId = new Map<string, RouteSlot>();

  orderedSlideIds.forEach((slideId, index) => {
    const slot = slots[index];

    if (slot) {
      slotBySlideId.set(slideId, slot);
    }
  });

  return slides.map((slide) => {
    const slot = slotBySlideId.get(slide.id);

    if (!slot || (slide.x === slot.x && slide.y === slot.y)) {
      return slide;
    }

    return { ...slide, x: slot.x, y: slot.y };
  });
}
