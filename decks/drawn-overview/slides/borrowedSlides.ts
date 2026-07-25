import type { DeckContent } from "../../../webapp/src/decks/types";
import type { AuthoredSlide } from "../../../webapp/src/slides/types";
import spectraContent from "../../spectra/index";
import facetContent from "../../facet/index";
import freightContent from "../../freight/index";

/**
 * Pull named slides out of an owning deck's own built `DeckContent`, by
 * reference — never re-declared (decks/README.md's materialization
 * convention: re-declaring a slide with the same id is what trips
 * `composeCanvasScene`'s cross-deck duplicate-id throw). Throws at module
 * load if an id doesn't resolve there, so a typo fails immediately in every
 * environment (dev, vitest, export) instead of only surfacing at export time
 * as a dead-link build failure.
 */
function pluck(owner: DeckContent, ids: string[]): AuthoredSlide[] {
  return ids.map((id) => {
    const slide = owner.slides.find((candidate) => candidate.id === id);
    if (!slide) {
      throw new Error(`drawn-overview: borrowed slide id "${id}" not found in its owning deck`);
    }
    return slide;
  });
}

/**
 * The diagram's cross-deck drill-down targets: spectra for "Rich
 * Visualizations", facet for "Interactive Analytics", freight (with real
 * cargo — the reel's video and a still's image) for "Media & Export". Kept
 * off `index.ts`'s own `slides` array in dev/vitest — see the
 * `__SHUTTLE_DECK__` gate there — since the dev canvas composes every
 * registered deck at once and each of these ids is already live under its
 * own deck; only drawn-overview's scoped export registers this deck alone,
 * which is exactly where the exported artifact's `PresentationApp` needs
 * them present to resolve a run.
 */
export const BORROWED_SLIDES: AuthoredSlide[] = [
  ...pluck(spectraContent, ["spectra-plasma", "spectra-life"]),
  ...pluck(facetContent, ["facet-landscape", "facet-threshold"]),
  ...pluck(freightContent, ["freight-reel", "freight-still"]),
];
