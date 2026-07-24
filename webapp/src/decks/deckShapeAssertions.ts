import { expect } from "vitest";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../canvas/deckLayout";
import type { DeckContent } from "./types";

export type CanonicalDeckShapeOptions = {
  /** Assert the canonical single-row layout (`index * (width + DECK_ROW_GAP)`, y 0). Default true. */
  row?: boolean;
  /** Slide width/height to expect when `row` is asserted. Defaults to `CANVAS_SLIDE_SIZE`. */
  width?: number;
  height?: number;
};

/**
 * The shape every canonical (row-laid-out) deck content module shares: slide
 * ids in the given order and unique, live content + search text on every
 * slide, one centered scale-1 viewport target and one route entry per slide
 * in the same order, and (unless opted out) the canonical single-row
 * positions. Extracted from the near-clone assertions repeated across
 * `src/decks/*.test.ts`.
 */
export function expectCanonicalDeckShape(
  deck: DeckContent,
  expectedIds: string[],
  options: CanonicalDeckShapeOptions = {},
): void {
  const { row = true, width = CANVAS_SLIDE_SIZE.width, height = CANVAS_SLIDE_SIZE.height } = options;

  expect(deck.slides.map((slide) => slide.id)).toEqual(expectedIds);
  expect(new Set(deck.slides.map((slide) => slide.id)).size).toBe(expectedIds.length);
  expect(deck.slideRoute).toEqual(expectedIds);

  expect(deck.viewportTargets.map((target) => target.id)).toEqual(expectedIds);
  deck.viewportTargets.forEach((target, index) => {
    const slide = deck.slides[index];
    expect(target.x).toBe(slide.x + slide.width / 2);
    expect(target.y).toBe(slide.y + slide.height / 2);
    expect(target.scale).toBe(1);
  });

  for (const slide of deck.slides) {
    expect(slide).not.toHaveProperty("kind");
    expect(slide.content).toBeTruthy();
    expect(slide.searchText).toBeTruthy();
  }

  if (row) {
    const step = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;
    deck.slides.forEach((slide, index) => {
      expect(slide.x).toBe(index * step);
      expect(slide.y).toBe(0);
      expect(slide.width).toBe(width);
      expect(slide.height).toBe(height);
    });
  }
}
