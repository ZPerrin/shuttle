import type { SlideDefinition } from "../slides/types";
import type { Point } from "./viewport";
import {
  arrangeSlidesAsDeckRow,
  arrangeSlidesAsDeckStack,
  CANVAS_SLIDE_SIZE,
  DECK_STACK_STRIDE,
  frontSlideId,
  stackOrderFromLead,
  type DeckLayoutMode,
} from "./deckLayout";

/**
 * How the source decks are arranged across the whole canvas (each deck stays a
 * collapsed stack): a vertical column, a horizontal row, a dense grid, or left
 * wherever they were last dragged (free).
 */
export type DeckArrangement = "column" | "row" | "grid" | "free";

type ArrangeDeckGroupOptions = {
  slides: SlideDefinition[];
  deckId: string;
  leadSlideId?: string;
  orderedSlideIds?: string[];
};

/**
 * Which order the column/row/grid arrangement visits decks in:
 * - "position" (default): each deck's current anchor, top-to-bottom then
 *   left-to-right — re-arranging preserves the reading order already on
 *   screen. Used by the whole-canvas arrangement toggle (column/row/grid/free).
 * - "insertion": the order decks first appear in the `slides` array. Used by
 *   the "collapse every deck" stack-mode path, which has no camera-derived
 *   position to sort by when no lead slide targets a specific deck.
 *
 * These were two accidental, independently-drifting implementations
 * (`arrangeSlidesAsDeckStacks` vs `arrangeDecksOnCanvas`) before this param
 * unified them onto one placement implementation (review C5).
 */
type ColumnGroupOrder = "position" | "insertion";

// Dense-grid cell pitch — tighter than the column/row stride so a grid of decks
// reads as compact, while still clearing each collapsed stack's footprint.
// Exported so App-level tests can derive a grid cell's position instead of
// hardcoding it.
export const DECK_GRID_STRIDE = {
  x: CANVAS_SLIDE_SIZE.width + 360,
  y: CANVAS_SLIDE_SIZE.height + 340,
} as const;

/**
 * Column count for the dense-grid arrangement: `ceil(sqrt(n))`, so the grid
 * reads roughly square regardless of how many decks are registered. Exported
 * so a caller that needs to derive a grid cell's position (App-level tests)
 * shares this formula instead of re-deriving it, which would silently drift
 * from the arrangement it is supposed to be pinning.
 */
export function gridColumnsForDeckCount(count: number): number {
  return Math.max(1, Math.ceil(Math.sqrt(count)));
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

function orderedDeckGroups(
  slides: SlideDefinition[],
  groupOrder: ColumnGroupOrder,
): SlideDefinition[][] {
  const groups = slidesGroupedByDeck(slides);

  if (groupOrder === "insertion") {
    return groups;
  }

  return groups
    .map((group) => ({ group, anchor: anchorForSlides(group) }))
    .sort((first, second) => first.anchor.y - second.anchor.y || first.anchor.x - second.anchor.x)
    .map(({ group }) => group);
}

/**
 * Reposition every source deck's collapsed stack into a whole-canvas
 * arrangement: a vertical column, a horizontal row, a dense grid, or — for
 * "free" — left exactly where they are (the caller restores dragged
 * positions).
 */
export function arrangeDecksOnCanvas({
  slides,
  arrangement,
  origin = { x: 0, y: 0 },
  leadSlideId,
  groupOrder = "position",
}: {
  slides: SlideDefinition[];
  arrangement: DeckArrangement;
  origin?: Point;
  leadSlideId?: string;
  groupOrder?: ColumnGroupOrder;
}): SlideDefinition[] {
  if (arrangement === "free") {
    return slides;
  }

  const ordered = orderedDeckGroups(slides, groupOrder);
  const count = ordered.length;
  const columns =
    arrangement === "row"
      ? Math.max(1, count)
      : arrangement === "grid"
        ? gridColumnsForDeckCount(count)
        : 1;
  const stride =
    arrangement === "grid"
      ? DECK_GRID_STRIDE
      : { x: DECK_STACK_STRIDE, y: DECK_STACK_STRIDE };

  const arrangedById = new Map<string, SlideDefinition>();
  ordered.forEach((group, index) => {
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
    : stackOrderFromLead(group, frontSlideId(group));
  const slidesById = new Map(group.map((slide) => [slide.id, slide]));
  const orderedGroup = orderedIds.flatMap((slideId) => slidesById.get(slideId) ?? []);

  return mergeArrangedGroup(
    slides,
    arrangeSlidesAsDeckRow({ slides: orderedGroup, origin: anchorForSlides(group) }),
  );
}

/**
 * Dispatch a per-deck layout-mode change (stack / unstacked / free) for
 * either scene:
 * - single-deck scene (`isCanvasScene: false`): every slide is treated as one
 *   flat deck — any `deckId` field on a slide is deliberately ignored, so a
 *   stray/mixed `deckId` cannot leak composed-scene behavior into a
 *   single-deck view.
 * - composed canvas scene (`isCanvasScene: true`): slides are grouped by
 *   `deckId` (deckless slides bucket into one pseudo-deck). With a
 *   `leadSlideId` that resolves to a real deck, only that deck's group is
 *   touched; with no resolvable target deck, every deck's collapsed stack is
 *   re-columned (insertion-ordered — see `arrangeDecksOnCanvas`'s
 *   `groupOrder`).
 *
 * `isCanvasScene` is an explicit flag from the caller rather than an
 * inference over `slides` (the review's C5: the old `slides.some(s =>
 * s.deckId)` check could not tell a genuinely single-deck scene from a
 * composed scene mid-transition where the lead slide happens to be deckless).
 */
export function layoutSlidesForDeckMode({
  slides,
  mode,
  isCanvasScene,
  leadSlideId,
  orderedSlideIds,
}: {
  slides: SlideDefinition[];
  mode: DeckLayoutMode;
  isCanvasScene: boolean;
  leadSlideId?: string;
  orderedSlideIds?: string[];
}): SlideDefinition[] {
  const targetDeckId = leadSlideId
    ? slides.find((slide) => slide.id === leadSlideId)?.deckId
    : undefined;

  if (mode === "stack") {
    if (isCanvasScene) {
      return targetDeckId
        ? arrangeDeckGroupAsStack({ slides, deckId: targetDeckId, leadSlideId })
        : arrangeDecksOnCanvas({
            slides,
            arrangement: "column",
            leadSlideId,
            groupOrder: "insertion",
          });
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
