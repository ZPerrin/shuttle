import { createElement } from "react";
import type { DeckContent } from "../../webapp/src/decks/types";
import type { AuthoredSlide } from "../../webapp/src/slides/types";
import { CANVAS_SLIDE_SIZE } from "../../webapp/src/canvas/deckLayout";
import { rowDeckContent } from "../../webapp/src/decks/rowDeckContent";
import { DiagramSlide } from "../../webapp/src/slides/DiagramSlide";
import { ClassesSlide, ExtractionSlide, RoutingSlide } from "./slides/DetailSlides";
import { BORROWED_SLIDES } from "./slides/borrowedSlides";
import svgMarkup from "./deck.drawing.svg?raw";

const GAP = 160;
const { width, height } = CANVAS_SLIDE_SIZE;

const detailSlides: AuthoredSlide[] = [
  {
    id: "drawn-overview-classes",
    searchText: "drawn overview document classes contract fields validation",
    x: width + GAP,
    y: 0,
    width,
    height,
    content: createElement(ClassesSlide),
  },
  {
    id: "drawn-overview-routing",
    searchText: "drawn overview classification routing compute filter",
    x: (width + GAP) * 2,
    y: 0,
    width,
    height,
    content: createElement(RoutingSlide),
  },
  {
    id: "drawn-overview-extraction",
    searchText: "drawn overview extraction models composed contract",
    x: (width + GAP) * 3,
    y: 0,
    width,
    height,
    content: createElement(ExtractionSlide),
  },
];

const diagramSlide: AuthoredSlide = {
  id: "drawn-overview-diagram",
  searchText: "drawn overview excalidraw diagram architecture drill down template",
  x: 0,
  y: 0,
  width,
  height,
  content: createElement(DiagramSlide, {
    svgMarkup,
    slides: detailSlides,
    title: "Drawn Overview",
    deckId: "drawn-overview",
  }),
};

const content: DeckContent = rowDeckContent([diagramSlide, ...detailSlides]);

// The diagram's cross-deck drill-down targets materialize into this deck's
// own `slides` (decks/README.md) ONLY on drawn-overview's own scoped export
// build — never in dev or vitest, where the registry composes every deck at
// once (`App.tsx`'s `composeCanvasScene`) and each borrowed id is already
// live under its owning deck; adding it here too would be the same id
// registered twice and trip `composeCanvasScene`'s cross-deck duplicate
// throw. A scoped export registers this deck alone, so that collision can't
// happen there, and it's exactly where the exported `PresentationApp` needs
// the borrowed slides present to resolve a run. Off `slideRoute`
// deliberately: these are drill-down targets, not stops in the deck's own
// route.
if (typeof __SHUTTLE_DECK__ === "string" && __SHUTTLE_DECK__ === "drawn-overview") {
  content.slides = [...content.slides, ...BORROWED_SLIDES];
  content.viewportTargets = [
    ...content.viewportTargets,
    ...BORROWED_SLIDES.map((slide) => ({
      id: slide.id,
      x: slide.x + slide.width / 2,
      y: slide.y + slide.height / 2,
      scale: 1,
    })),
  ];
}

export default content;
