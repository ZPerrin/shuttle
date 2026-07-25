import { createElement } from "react";
import type { DeckContent } from "../../webapp/src/decks/types";
import type { AuthoredSlide } from "../../webapp/src/slides/types";
import { CANVAS_SLIDE_SIZE } from "../../webapp/src/canvas/deckLayout";
import { rowDeckContent } from "../../webapp/src/decks/rowDeckContent";
import { DiagramSlide } from "../../webapp/src/slides/DiagramSlide";
import svgMarkup from "./deck.drawing.svg?raw";

const { width, height } = CANVAS_SLIDE_SIZE;

const diagramSlide: AuthoredSlide = {
  id: "drawn-overview-diagram",
  searchText:
    "drawn overview excalidraw author slides public demo entrypoint rich authored visualizations dynamic interactive data visualizations simulations rapid prototyping ship decks single HTML files cross deck drill down",
  x: 0,
  y: 0,
  width,
  height,
  content: createElement(DiagramSlide, {
    svgMarkup,
    // Unused by DiagramSlide itself (bound-id resolution moved host-side —
    // see DiagramSlide.tsx's own comment); kept as [] rather than removed
    // since the prop is still required by its type.
    slides: [],
    title: "Drawn Overview",
    deckId: "drawn-overview",
  }),
};

const content: DeckContent = rowDeckContent([diagramSlide]);

// The diagram's cross-deck drill-down targets (spectra/facet/freight, per
// this deck's own deck.drawing.svg data-bound-slides) are no longer
// hand-spliced here. A scoped export build auto-materializes them into
// `content` above by a source transform — deckScopePlugin.ts's
// injectBorrowedSlides appends its own import + splice statements after
// this file's code runs, picking each borrowed slide by reference from its
// owning deck's own built content (never re-declared — decks/README.md).
// That transform is build-only and gated to the deck actually being
// exported, so it never runs in dev or vitest: there the registry composes
// every deck at once (App.tsx's composeCanvasScene), each bound id is
// already live under its own deck, and splicing a second copy in here too
// would be the same id registered twice, tripping composeCanvasScene's
// cross-deck duplicate throw.

export default content;
