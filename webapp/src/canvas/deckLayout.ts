import type { SlideDefinition } from "../slides/types";
import type { Point } from "./viewport";

export type DeckLayoutMode = "free" | "stack" | "unstacked";

type ArrangeSlidesAsDeckStackOptions = {
  slides: SlideDefinition[];
  anchor?: Point;
  offset?: Point;
  leadSlideId?: string;
};

type ArrangeSlidesAsDeckRowOptions = {
  slides: SlideDefinition[];
  origin?: Point;
  gap?: number;
  orderedSlideIds?: string[];
};

export const CANVAS_SLIDE_SIZE = {
  width: 960,
  height: 540,
} as const;

// Leave enough air for the route to read as connective tissue instead of a
// tiny bridge between nearly-touching cards.
export const DECK_ROW_GAP = CANVAS_SLIDE_SIZE.width / 3;

// Collapsed source decks sit far enough apart that expanding one deck cannot
// accidentally pull a neighboring deck into its route tether.
export const DECK_STACK_STRIDE = 1500;

const DECK_STACK_OFFSET = {
  x: 28,
  y: 22,
} as const;

export function asCanonicalSlide(slide: SlideDefinition): SlideDefinition {
  return {
    ...slide,
    width: CANVAS_SLIDE_SIZE.width,
    height: CANVAS_SLIDE_SIZE.height,
  };
}

/**
 * Per-deck layout: arrange ONE deck's own slides (a flat list — no
 * `deckId`-based grouping) as a collapsed stack or an unstacked row. Whole-
 * canvas placement of multiple decks lives in `deckArrangement.ts`, built on
 * top of these primitives.
 */
export function arrangeSlidesAsDeckStack({
  slides,
  anchor = { x: 0, y: 0 },
  offset = DECK_STACK_OFFSET,
  leadSlideId,
}: ArrangeSlidesAsDeckStackOptions): SlideDefinition[] {
  const orderedSlideIds = stackOrderFromLead(slides, leadSlideId);
  const stackIndexBySlideId = new Map(
    orderedSlideIds.map((slideId, index) => [slideId, index] satisfies [string, number]),
  );

  return slides.map((slide, index) => ({
    ...asCanonicalSlide(slide),
    x: anchor.x + offset.x * (stackIndexBySlideId.get(slide.id) ?? index),
    y: anchor.y + offset.y * (stackIndexBySlideId.get(slide.id) ?? index),
  }));
}

export function stackOrderFromLead(
  slides: Pick<SlideDefinition, "id">[],
  leadSlideId?: string,
): string[] {
  if (slides.length === 0) {
    return [];
  }

  const slideIds = slides.map((slide) => slide.id);
  const leadIndex = leadSlideId ? slideIds.indexOf(leadSlideId) : -1;
  const startIndex = leadIndex >= 0 ? leadIndex : 0;

  return [...slideIds.slice(startIndex), ...slideIds.slice(0, startIndex)];
}

export function stackDepthForSlide(
  slides: Pick<SlideDefinition, "id">[],
  slideId: string,
  leadSlideId?: string,
): number {
  const orderedSlideIds = stackOrderFromLead(slides, leadSlideId);
  const index = orderedSlideIds.indexOf(slideId);

  return index >= 0 ? index : orderedSlideIds.length;
}

export function arrangeSlidesAsDeckRow({
  slides,
  origin = { x: 0, y: 0 },
  gap = DECK_ROW_GAP,
  orderedSlideIds,
}: ArrangeSlidesAsDeckRowOptions): SlideDefinition[] {
  const slideIds = slides.map((slide) => slide.id);
  const idSet = new Set(slideIds);
  const requestedOrder = orderedSlideIds?.filter((slideId) => idSet.has(slideId)) ?? [];
  const requestedSet = new Set(requestedOrder);
  const orderedIds = requestedOrder.length > 0
    ? [...requestedOrder, ...slideIds.filter((slideId) => !requestedSet.has(slideId))]
    : slideIds;
  const rankBySlideId = new Map(
    orderedIds.map((slideId, index) => [slideId, index] satisfies [string, number]),
  );

  return slides.map((slide) => ({
    ...asCanonicalSlide(slide),
    x: origin.x + (rankBySlideId.get(slide.id) ?? 0) * (CANVAS_SLIDE_SIZE.width + gap),
    y: origin.y,
  }));
}

/**
 * Given a deck's own slides, pick a stable "front" slide id to lead with when
 * nothing more specific (an explicit lead, a route order) is available:
 * whichever slide currently sits closest to the top-left.
 */
export function frontSlideId(slides: SlideDefinition[]): string | undefined {
  return [...slides]
    .sort((first, second) => first.x - second.x || first.y - second.y)
    .at(0)?.id;
}
