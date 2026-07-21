import type { Deck } from "../decks/types";
import type { SlideDefinition } from "../slides/types";
import type { ViewportFrame } from "../canvas/frames";

export const DECK_LAYOUT_VERSION = 1;

export type DeckLayoutSidecar = {
  version: typeof DECK_LAYOUT_VERSION;
  slideRoute: string[];
  /** Reserved for a future deck-local authoring view; read-side only in v1. */
  slides?: Record<string, { x: number; y: number }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Project the app's frame route into one deck's sidecar vocabulary: slide
 * ids in stop order, filtered to the deck's own slides so a composed
 * canvas-scene route persists per deck. A slide with several route stops
 * collapses to its first stop (the sidecar has no frame concept).
 */
export function serializeDeckLayout({
  deck,
  frames,
  routeFrameIds,
}: {
  deck: Deck;
  frames: ViewportFrame[];
  routeFrameIds: string[];
}): DeckLayoutSidecar {
  const slideIdByFrameId = new Map(frames.map((frame) => [frame.id, frame.slideId]));
  const deckSlideIds = new Set(deck.slides.map((slide) => slide.id));
  const slideRoute: string[] = [];

  for (const frameId of routeFrameIds) {
    const slideId = slideIdByFrameId.get(frameId);

    if (slideId && deckSlideIds.has(slideId) && !slideRoute.includes(slideId)) {
      slideRoute.push(slideId);
    }
  }

  return { version: DECK_LAYOUT_VERSION, slideRoute };
}

/**
 * Merge a UI-owned sidecar over an authored deck. An unknown version or a
 * non-object sidecar warns and leaves the deck as authored; stale slide ids
 * drop silently; a missing route keeps the authored route. A sidecar route
 * that resolves to NO stops over a routed deck — an empty array, or one whose
 * every id went stale — warns and keeps the authored route rather than
 * silently killing navigation; remove the sidecar to genuinely unroute a deck.
 */
export function applyDeckLayout(deck: Deck, sidecar: unknown): Deck {
  if (!isRecord(sidecar) || sidecar.version !== DECK_LAYOUT_VERSION) {
    console.warn(
      `[shuttle] ignoring deck.layout.json for "${deck.id}": expected version ${DECK_LAYOUT_VERSION}`,
    );
    return deck;
  }

  const slideIds = new Set(deck.slides.map((slide) => slide.id));
  let route: string[];
  if (Array.isArray(sidecar.slideRoute)) {
    const filtered = sidecar.slideRoute.filter(
      (slideId): slideId is string => typeof slideId === "string" && slideIds.has(slideId),
    );
    if (filtered.length === 0 && deck.slideRoute.length > 0) {
      console.warn(
        `[shuttle] ignoring empty slideRoute in deck.layout.json for "${deck.id}": keeping the authored route`,
      );
      route = deck.slideRoute;
    } else {
      route = filtered;
    }
  } else {
    route = deck.slideRoute;
  }
  const overrides = isRecord(sidecar.slides) ? sidecar.slides : {};
  const slides = deck.slides.map((slide): SlideDefinition => {
    const override = overrides[slide.id];

    return isRecord(override) && typeof override.x === "number" && typeof override.y === "number"
      ? { ...slide, x: override.x, y: override.y }
      : slide;
  });

  return { ...deck, slideRoute: route, slides };
}
