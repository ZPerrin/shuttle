import type { SlideDefinition } from "../slides/types";
import {
  arrangeSlidesAsDeckStack,
  CANVAS_SLIDE_SIZE,
  DECK_STACK_STRIDE,
} from "../canvas/deckLayout";
import type { Deck } from "./types";

export const CANVAS_SCENE_ID = "canvas-scene";
export const GLOBAL_DECK_STRIDE = DECK_STACK_STRIDE;

/**
 * Project every registered deck into one shared canvas. Deck-authored
 * geometry stays private to the package; the canvas scene owns the initial
 * arrangement and exposes each package as a collapsed stack.
 */
export function composeCanvasScene(decks: Deck[]): Deck {
  if (decks.length === 0) {
    throw new Error("The canvas scene needs at least one registered deck");
  }

  const seenSlideIds = new Set<string>();
  const slides = decks.flatMap((deck, deckIndex) => {
    for (const slide of deck.slides) {
      if (seenSlideIds.has(slide.id)) {
        throw new Error(
          `Slide id "${slide.id}" is duplicated across registered decks; canvas-scene slide ids must be unique`,
        );
      }
      seenSlideIds.add(slide.id);
    }

    return arrangeSlidesAsDeckStack({
      slides: deck.slides.map((slide) => ({ ...slide, deckId: deck.id })),
      anchor: { x: 0, y: deckIndex * GLOBAL_DECK_STRIDE },
    });
  });
  const slidesById = new Map(slides.map((slide) => [slide.id, slide]));
  const route = decks.flatMap((deck) => deck.slideRoute);

  return {
    id: CANVAS_SCENE_ID,
    title: "Canvas scene",
    description: "Every registered Shuttle deck on one tactile canvas.",
    slides,
    viewportTargets: slides.map((slide) => ({
      id: slide.id,
      x: slide.x + slide.width / 2,
      y: slide.y + slide.height / 2,
      scale: 1,
    })),
    // Route membership is deck-authored (and sidecar-merged upstream):
    // slides a deck leaves off its route stay orphans on the composed canvas scene
    // instead of being re-appended as trailing stops.
    slideRoute: route.filter((slideId) => slidesById.has(slideId)),
  };
}
