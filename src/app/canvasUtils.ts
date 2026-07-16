import {
  clampScale,
  focusViewportTarget,
  type ViewportTarget,
  type Point,
  type Size,
  type ViewportState,
} from "../canvas/viewport";
import type { Deck } from "../decks/types";
import type { SlideDefinition } from "../slides/types";

export type DeckLayoutMode = "free" | "stack" | "unstacked";
export type CanvasViewMode = "presentation";

export type ViewportFrame = {
  id: string;
  slideId: string;
  label: string;
  target: ViewportTarget;
};

export type CanvasAddress = {
  presentationId?: string;
  slideId?: string;
  frameId?: string;
  viewMode?: CanvasViewMode;
  deckLayoutMode?: DeckLayoutMode;
  x?: number;
  y?: number;
  scale?: number;
};

type ScreenPointToCanvasPointOptions = {
  viewport: ViewportState;
  point: Point;
};

type CreateSlideOptions = {
  viewport: ViewportState;
  attentionPoint: Point;
};

type FrameViewportOptions = {
  slide: SlideDefinition;
  viewport: ViewportState;
  viewportSize: Size;
  frameNumber: number;
};

type ViewportTargetForSlideFrameOptions = {
  slide: SlideDefinition;
  viewportSize: Size;
  padding?: number;
};

type ViewportForSlideAtScaleOptions = {
  slide: SlideDefinition;
  viewportSize: Size;
  scale: number;
};

type ViewportTargetForSlidesOptions = {
  slides: SlideDefinition[];
  viewportSize: Size;
  id: string;
  padding?: number;
};

type SlideAtScreenPointOptions = {
  slides: SlideDefinition[];
  viewport: ViewportState;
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

function numberCode(input: number): string {
  return input.toString().padStart(3, "0");
}

function titleCase(input: string): string {
  return input.replace(/\b\w/g, (character) => character.toUpperCase());
}

export function frameLabelForSlide(
  slide: Pick<SlideDefinition, "id">,
  frameNumber: number,
): string {
  return `${titleCase(slide.id)} frame ${numberCode(frameNumber)}`;
}

export function screenPointToCanvasPoint({ viewport, point }: ScreenPointToCanvasPointOptions): Point {
  return {
    x: Math.round(((point.x - viewport.x) / viewport.scale) * 100) / 100,
    y: Math.round(((point.y - viewport.y) / viewport.scale) * 100) / 100,
  };
}

export function createSlideAtAttention({
  viewport,
  attentionPoint,
}: CreateSlideOptions): { slide: SlideDefinition; viewportTarget: ViewportTarget } {
  const center = screenPointToCanvasPoint({ viewport, point: attentionPoint });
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

export function frameViewportForSlide({
  slide,
  viewport,
  viewportSize,
  frameNumber,
}: FrameViewportOptions): ViewportFrame {
  const id = `${slide.id}-frame-${numberCode(frameNumber)}`;
  const target = screenPointToCanvasPoint({
    viewport,
    point: {
      x: viewportSize.width / 2,
      y: viewportSize.height / 2,
    },
  });

  return {
    id,
    slideId: slide.id,
    label: frameLabelForSlide(slide, frameNumber),
    target: {
      id,
      x: target.x,
      y: target.y,
      scale: viewport.scale,
    },
  };
}

export function viewportTargetForSlideFrame({
  slide,
  viewportSize,
  padding = 32,
}: ViewportTargetForSlideFrameOptions): ViewportTarget {
  const availableWidth = Math.max(1, viewportSize.width - padding * 2);
  const availableHeight = Math.max(1, viewportSize.height - padding * 2);
  const scale = clampScale(Math.min(availableWidth / slide.width, availableHeight / slide.height));

  return {
    id: `${slide.id}-frame`,
    x: slide.x + slide.width / 2,
    y: slide.y + slide.height / 2,
    scale,
  };
}

export function viewportForSlideAtScale({
  slide,
  viewportSize,
  scale,
}: ViewportForSlideAtScaleOptions): ViewportState {
  return focusViewportTarget(
    {
      id: `${slide.id}-viewport`,
      x: slide.x + slide.width / 2,
      y: slide.y + slide.height / 2,
      scale,
    },
    viewportSize,
  );
}

export function viewportTargetForSlides({
  slides,
  viewportSize,
  id,
  padding = 64,
}: ViewportTargetForSlidesOptions): ViewportTarget {
  if (slides.length === 0) {
    return {
      id,
      x: 0,
      y: 0,
      scale: 1,
    };
  }

  const minX = Math.min(...slides.map((slide) => slide.x));
  const minY = Math.min(...slides.map((slide) => slide.y));
  const maxX = Math.max(...slides.map((slide) => slide.x + slide.width));
  const maxY = Math.max(...slides.map((slide) => slide.y + slide.height));
  const boundsWidth = Math.max(1, maxX - minX);
  const boundsHeight = Math.max(1, maxY - minY);
  const availableWidth = Math.max(1, viewportSize.width - padding * 2);
  const availableHeight = Math.max(1, viewportSize.height - padding * 2);

  return {
    id,
    x: minX + boundsWidth / 2,
    y: minY + boundsHeight / 2,
    scale: clampScale(Math.min(availableWidth / boundsWidth, availableHeight / boundsHeight)),
  };
}

export function slideAtScreenPoint({
  slides,
  viewport,
  point,
}: SlideAtScreenPointOptions): SlideDefinition | undefined {
  const canvasPoint = screenPointToCanvasPoint({ viewport, point });

  return [...slides].reverse().find((slide) => {
    return (
      canvasPoint.x >= slide.x &&
      canvasPoint.x <= slide.x + slide.width &&
      canvasPoint.y >= slide.y &&
      canvasPoint.y <= slide.y + slide.height
    );
  });
}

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

export function parseCanvasAddress(input: string): CanvasAddress {
  const params = new URLSearchParams(input.startsWith("?") ? input.slice(1) : input);
  const layoutParam = params.get("layout");
  const viewParam = params.get("view");
  const xParam = params.get("x");
  const yParam = params.get("y");
  const scaleParam = params.get("scale");
  const x = xParam === null ? undefined : Number(xParam);
  const y = yParam === null ? undefined : Number(yParam);
  const scale = scaleParam === null ? undefined : Number(scaleParam);

  return {
    presentationId: params.get("presentation") ?? undefined,
    slideId: params.get("slide") ?? undefined,
    frameId: params.get("frame") ?? undefined,
    viewMode: viewParam === "presentation" ? "presentation" : undefined,
    deckLayoutMode:
      layoutParam === "free" || layoutParam === "stack" || layoutParam === "unstacked"
        ? layoutParam
        : undefined,
    x: typeof x === "number" && Number.isFinite(x) ? x : undefined,
    y: typeof y === "number" && Number.isFinite(y) ? y : undefined,
    scale: typeof scale === "number" && Number.isFinite(scale) ? scale : undefined,
  };
}

function slideCenter(slide: SlideDefinition): Point {
  return {
    x: slide.x + slide.width / 2,
    y: slide.y + slide.height / 2,
  };
}

/**
 * Keep a slide's on-screen position fixed across a re-layout: translate the
 * viewport so the slide's new canvas center lands on the same screen point
 * its old center occupied. Scale never changes.
 */
export function viewportPreservingSlidePosition({
  beforeSlide,
  afterSlide,
  viewport,
}: {
  beforeSlide?: SlideDefinition;
  afterSlide?: SlideDefinition;
  viewport: { x: number; y: number; scale: number };
}) {
  if (!beforeSlide || !afterSlide) {
    return viewport;
  }

  const beforeCenter = slideCenter(beforeSlide);
  const afterCenter = slideCenter(afterSlide);
  const screenPoint = {
    x: viewport.x + beforeCenter.x * viewport.scale,
    y: viewport.y + beforeCenter.y * viewport.scale,
  };

  return {
    x: screenPoint.x - afterCenter.x * viewport.scale,
    y: screenPoint.y - afterCenter.y * viewport.scale,
    scale: viewport.scale,
  };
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
 * One frame-shaped viewport target per slide. Not to be confused with
 * viewportTargetForSlides, which frames the whole set in a single target.
 */
export function viewportTargetsForEachSlide(
  slides: SlideDefinition[],
  size: Size,
): ViewportTarget[] {
  return slides.map((slide) => {
    const target = viewportTargetForSlideFrame({
      slide,
      viewportSize: size,
      padding: 64,
    });

    return {
      ...target,
      id: slide.id,
    };
  });
}

export function framesForSlides(
  frames: ViewportFrame[],
  slidesById: Map<string, SlideDefinition>,
  size: Size,
): ViewportFrame[] {
  return frames.map((frame) => {
    const slide = slidesById.get(frame.slideId);

    if (!slide) {
      return frame;
    }

    const target = viewportTargetForSlideFrame({
      slide,
      viewportSize: size,
      padding: 64,
    });

    return {
      ...frame,
      target: {
        ...target,
        id: frame.id,
      },
    };
  });
}

export function framesForDeck(deck: Deck): ViewportFrame[] {
  const targetsById = new Map(deck.viewportTargets.map((target) => [target.id, target]));
  // The deck's declared route drives frame order; targets it does not
  // mention keep their own order at the end.
  const routedIds = deck.slideRoute.filter((slideId) => targetsById.has(slideId));
  const unroutedIds = deck.viewportTargets
    .map((target) => target.id)
    .filter((slideId) => !routedIds.includes(slideId));

  return [...routedIds, ...unroutedIds].map((slideId) => {
    const target = targetsById.get(slideId)!;
    const slide = deck.slides.find((candidate) => candidate.id === slideId);
    const frameId = `${slideId}-frame-001`;

    return {
      id: frameId,
      slideId,
      label: slide ? frameLabelForSlide(slide, 1) : `${slideId} frame 001`,
      target: {
        ...target,
        id: frameId,
      },
    };
  });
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
