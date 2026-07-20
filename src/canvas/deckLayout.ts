import type { ViewportTarget, Point } from "./viewport";
import { screenPointToCanvasPoint } from "./projection";
import type { SlideDefinition } from "../slides/types";
import type { ViewportState } from "./viewport";

export type DeckLayoutMode = "free" | "stack" | "unstacked";

/**
 * How the source decks are arranged across the whole canvas (each deck stays a
 * collapsed stack): a vertical column, a horizontal row, a dense grid, or left
 * wherever they were last dragged (free).
 */
export type DeckArrangement = "stack" | "row" | "grid" | "free";

type CreateSlideOptions = {
  viewport: ViewportState;
  /** Cursor position (screen px) the new slide is centered on. */
  point: Point;
};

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

type ArrangeDeckGroupsOptions = {
  slides: SlideDefinition[];
  origin?: Point;
  leadSlideId?: string;
};

type ArrangeDeckGroupOptions = {
  slides: SlideDefinition[];
  deckId: string;
  leadSlideId?: string;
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

// Dense-grid cell pitch — tighter than the column/row stride so a grid of decks
// reads as compact, while still clearing each collapsed stack's footprint.
const DECK_GRID_STRIDE = {
  x: CANVAS_SLIDE_SIZE.width + 360,
  y: CANVAS_SLIDE_SIZE.height + 340,
} as const;

export function createSlideAtPoint({
  viewport,
  point,
}: CreateSlideOptions): { slide: SlideDefinition; viewportTarget: ViewportTarget } {
  const center = screenPointToCanvasPoint({ viewport, point });
  // Slides carry no human-facing name: the id only needs to be unique, and
  // the content is authored later (usually by an agent) directly in code.
  const id = `slide-${crypto.randomUUID()}`;

  return {
    slide: {
      id,
      x: center.x - CANVAS_SLIDE_SIZE.width / 2,
      y: center.y - CANVAS_SLIDE_SIZE.height / 2,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
    },
    viewportTarget: {
      id,
      x: center.x,
      y: center.y,
      scale: 0.9,
    },
  };
}

function asCanonicalSlide(slide: SlideDefinition): SlideDefinition {
  return {
    ...slide,
    width: CANVAS_SLIDE_SIZE.width,
    height: CANVAS_SLIDE_SIZE.height,
  };
}

export function arrangeSlidesAsDeckStack({
  slides,
  anchor = { x: 0, y: 0 },
  offset = DECK_STACK_OFFSET,
  leadSlideId,
}: ArrangeSlidesAsDeckStackOptions): SlideDefinition[] {
  const orderedSlideIds = carouselSlideIdsFromLead(slides, leadSlideId);
  const stackIndexBySlideId = new Map(
    orderedSlideIds.map((slideId, index) => [slideId, index] satisfies [string, number]),
  );

  return slides.map((slide, index) => ({
    ...asCanonicalSlide(slide),
    x: anchor.x + offset.x * (stackIndexBySlideId.get(slide.id) ?? index),
    y: anchor.y + offset.y * (stackIndexBySlideId.get(slide.id) ?? index),
  }));
}

export function carouselSlideIdsFromLead(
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

export function carouselDepthForSlide(
  slides: Pick<SlideDefinition, "id">[],
  slideId: string,
  leadSlideId?: string,
): number {
  const orderedSlideIds = carouselSlideIdsFromLead(slides, leadSlideId);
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

function slidesGroupedByDeck(slides: SlideDefinition[]): SlideDefinition[][] {
  const groups = new Map<string, SlideDefinition[]>();

  for (const slide of slides) {
    const key = slide.deckId ?? "__single-deck__";
    const group = groups.get(key) ?? [];

    group.push(slide);
    groups.set(key, group);
  }

  return Array.from(groups.values());
}

function frontSlideId(slides: SlideDefinition[]): string | undefined {
  return [...slides]
    .sort((first, second) => first.x - second.x || first.y - second.y)
    .at(0)?.id;
}

/** Arrange source decks as independently collapsed stacks on one horizontal shelf. */
export function arrangeSlidesAsDeckStacks({
  slides,
  origin = { x: 0, y: 0 },
  leadSlideId,
}: ArrangeDeckGroupsOptions): SlideDefinition[] {
  const arrangedById = new Map<string, SlideDefinition>();

  slidesGroupedByDeck(slides).forEach((group, deckIndex) => {
    const groupLead = group.some((slide) => slide.id === leadSlideId)
      ? leadSlideId
      : frontSlideId(group);
    const arranged = arrangeSlidesAsDeckStack({
      slides: group,
      anchor: { x: origin.x, y: origin.y + deckIndex * DECK_STACK_STRIDE },
      leadSlideId: groupLead,
    });

    arranged.forEach((slide) => arrangedById.set(slide.id, slide));
  });

  return slides.map((slide) => arrangedById.get(slide.id) ?? slide);
}

/**
 * Reposition every source deck's collapsed stack into a whole-canvas
 * arrangement: a vertical column (stack), a horizontal row, a dense grid, or —
 * for "free" — left exactly where they are (the caller restores dragged
 * positions). Deck order follows each deck's current anchor (top-to-bottom,
 * then left-to-right) so re-arranging preserves the reading order on screen.
 */
export function arrangeDecksOnCanvas({
  slides,
  arrangement,
  origin = { x: 0, y: 0 },
  leadSlideId,
}: {
  slides: SlideDefinition[];
  arrangement: DeckArrangement;
  origin?: Point;
  leadSlideId?: string;
}): SlideDefinition[] {
  if (arrangement === "free") {
    return slides;
  }

  const ordered = slidesGroupedByDeck(slides)
    .map((group) => ({ group, anchor: anchorForSlides(group) }))
    .sort((first, second) => first.anchor.y - second.anchor.y || first.anchor.x - second.anchor.x);

  const count = ordered.length;
  const columns =
    arrangement === "row"
      ? Math.max(1, count)
      : arrangement === "grid"
        ? Math.max(1, Math.ceil(Math.sqrt(count)))
        : 1;
  const stride =
    arrangement === "grid"
      ? DECK_GRID_STRIDE
      : { x: DECK_STACK_STRIDE, y: DECK_STACK_STRIDE };

  const arrangedById = new Map<string, SlideDefinition>();
  ordered.forEach(({ group }, index) => {
    const groupLead = group.some((slide) => slide.id === leadSlideId)
      ? leadSlideId
      : frontSlideId(group);
    const arranged = arrangeSlidesAsDeckStack({
      slides: group,
      anchor: {
        x: origin.x + (index % columns) * stride.x,
        y: origin.y + Math.floor(index / columns) * stride.y,
      },
      leadSlideId: groupLead,
    });

    arranged.forEach((slide) => arrangedById.set(slide.id, slide));
  });

  return slides.map((slide) => arrangedById.get(slide.id) ?? slide);
}

function anchorForSlides(slides: SlideDefinition[]): Point {
  return {
    x: Math.min(...slides.map((slide) => slide.x)),
    y: Math.min(...slides.map((slide) => slide.y)),
  };
}

function mergeArrangedGroup(
  slides: SlideDefinition[],
  arranged: SlideDefinition[],
): SlideDefinition[] {
  const arrangedById = new Map(arranged.map((slide) => [slide.id, slide]));

  return slides.map((slide) => arrangedById.get(slide.id) ?? slide);
}

/** Collapse one source deck in place while leaving every other deck untouched. */
export function arrangeDeckGroupAsStack({
  slides,
  deckId,
  leadSlideId,
}: ArrangeDeckGroupOptions): SlideDefinition[] {
  const group = slides.filter((slide) => slide.deckId === deckId);

  if (group.length === 0) {
    return slides;
  }

  return mergeArrangedGroup(
    slides,
    arrangeSlidesAsDeckStack({
      slides: group,
      anchor: anchorForSlides(group),
      leadSlideId,
    }),
  );
}

/** Expand one source deck in place while leaving every other deck collapsed. */
export function arrangeDeckGroupAsRow({
  slides,
  deckId,
  orderedSlideIds,
}: ArrangeDeckGroupOptions): SlideDefinition[] {
  const group = slides.filter((slide) => slide.deckId === deckId);

  if (group.length === 0) {
    return slides;
  }

  const groupIds = new Set(group.map((slide) => slide.id));
  const requestedOrder = orderedSlideIds?.filter((slideId) => groupIds.has(slideId)) ?? [];
  const requestedSet = new Set(requestedOrder);
  const orderedIds = requestedOrder.length > 0
    ? [...requestedOrder, ...group.map((slide) => slide.id).filter((id) => !requestedSet.has(id))]
    : carouselSlideIdsFromLead(group, frontSlideId(group));
  const slidesById = new Map(group.map((slide) => [slide.id, slide]));
  const orderedGroup = orderedIds.flatMap((slideId) => slidesById.get(slideId) ?? []);

  return mergeArrangedGroup(
    slides,
    arrangeSlidesAsDeckRow({ slides: orderedGroup, origin: anchorForSlides(group) }),
  );
}

/** Expand each source deck into its own horizontal lane for spatial editing. */
export function arrangeSlidesAsDeckRows({
  slides,
  origin = { x: 0, y: 0 },
}: ArrangeDeckGroupsOptions): SlideDefinition[] {
  const arrangedById = new Map<string, SlideDefinition>();

  slidesGroupedByDeck(slides).forEach((group, deckIndex) => {
    const arranged = arrangeSlidesAsDeckRow({
      slides: group,
      origin: {
        x: origin.x,
        y: origin.y + deckIndex * (CANVAS_SLIDE_SIZE.height + DECK_ROW_GAP),
      },
    });

    arranged.forEach((slide) => arrangedById.set(slide.id, slide));
  });

  return slides.map((slide) => arrangedById.get(slide.id) ?? slide);
}

export function layoutSlidesForDeckMode({
  slides,
  mode,
  leadSlideId,
  orderedSlideIds,
}: {
  slides: SlideDefinition[];
  mode: DeckLayoutMode;
  leadSlideId?: string;
  orderedSlideIds?: string[];
}) {
  const isCanvasScene = slides.some((slide) => slide.deckId);
  const targetDeckId = leadSlideId
    ? slides.find((slide) => slide.id === leadSlideId)?.deckId
    : undefined;

  if (mode === "stack") {
    if (isCanvasScene) {
      return targetDeckId
        ? arrangeDeckGroupAsStack({ slides, deckId: targetDeckId, leadSlideId })
        : arrangeSlidesAsDeckStacks({ slides, leadSlideId });
    }

    return arrangeSlidesAsDeckStack({ slides, leadSlideId });
  }

  if (mode === "unstacked") {
    return isCanvasScene && targetDeckId
      ? arrangeDeckGroupAsRow({ slides, deckId: targetDeckId, orderedSlideIds })
      : arrangeSlidesAsDeckRow({ slides, orderedSlideIds });
  }

  return slides;
}

/**
 * An expanded deck rows its slides out to the RIGHT of its anchor, so any deck
 * that shares its horizontal band and starts to its right would be occluded.
 * Push those neighbours right by the expanded deck's overflow (its rowed-out
 * width beyond a single collapsed card) so they clear it. Decks above, below, or
 * to the left are untouched — which makes column arrangements a no-op and row /
 * grid / free arrangements reflow just the affected band.
 */
export function clearRightNeighborsForExpandedDeck(
  slides: SlideDefinition[],
  expandedDeckId: string,
): SlideDefinition[] {
  const expanded = slides.filter((slide) => slide.deckId === expandedDeckId);

  if (expanded.length === 0) {
    return slides;
  }

  const anchorX = Math.min(...expanded.map((slide) => slide.x));
  const anchorY = Math.min(...expanded.map((slide) => slide.y));
  const rightEdge = Math.max(...expanded.map((slide) => slide.x + slide.width));
  const overflow = rightEdge - anchorX - CANVAS_SLIDE_SIZE.width;

  if (overflow <= 0) {
    return slides;
  }

  const pushedDeckIds = new Set<string>();
  for (const group of slidesGroupedByDeck(slides)) {
    const deckId = group[0]?.deckId;

    if (!deckId || deckId === expandedDeckId) {
      continue;
    }

    const groupAnchorX = Math.min(...group.map((slide) => slide.x));
    const groupAnchorY = Math.min(...group.map((slide) => slide.y));

    // Same horizontal band (their card heights would overlap) and starting to
    // the right of the expanded deck's anchor.
    if (groupAnchorX > anchorX && Math.abs(groupAnchorY - anchorY) < CANVAS_SLIDE_SIZE.height) {
      pushedDeckIds.add(deckId);
    }
  }

  if (pushedDeckIds.size === 0) {
    return slides;
  }

  return slides.map((slide) =>
    slide.deckId && pushedDeckIds.has(slide.deckId) ? { ...slide, x: slide.x + overflow } : slide,
  );
}
