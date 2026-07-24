import type { AuthoredSlide } from "../slides/types";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../canvas/deckLayout";
import type { DeckContent } from "./types";

/**
 * One authored slide before placement. Omit `x`/`y`/`width`/`height` to fall
 * on the deck's default single row (canonical 960x540, `index * (width +
 * DECK_ROW_GAP)`, y 0); supply any of them (as `drawn-overview`'s diagram +
 * detail plates do) to place that slide by hand instead. Either way,
 * `rowDeckContent` closes the deck out identically.
 */
export type RowSlideDefinition = Partial<Pick<AuthoredSlide, "x" | "y" | "width" | "height">> &
  Pick<AuthoredSlide, "id"> &
  Omit<AuthoredSlide, "id" | "x" | "y" | "width" | "height">;

/**
 * The ~20-line positioning/targets/route coda five of six `decks/<id>/index.ts`
 * files repeated verbatim: row-place any definition missing its position,
 * then derive one centered scale-1 `viewportTargets` entry and one
 * `slideRoute` entry per slide, in definition order.
 */
export function rowDeckContent(definitions: RowSlideDefinition[]): DeckContent {
  const step = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;

  const slides: AuthoredSlide[] = definitions.map((definition, index) => ({
    ...definition,
    x: definition.x ?? index * step,
    y: definition.y ?? 0,
    width: definition.width ?? CANVAS_SLIDE_SIZE.width,
    height: definition.height ?? CANVAS_SLIDE_SIZE.height,
  }));

  return {
    slides,
    viewportTargets: slides.map((slide) => ({
      id: slide.id,
      x: slide.x + slide.width / 2,
      y: slide.y + slide.height / 2,
      scale: 1,
    })),
    slideRoute: slides.map((slide) => slide.id),
  };
}
