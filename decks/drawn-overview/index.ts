import { createElement } from "react";
import type { DeckContent } from "../../webapp/src/decks/types";
import type { AuthoredSlide } from "../../webapp/src/slides/types";
import { CANVAS_SLIDE_SIZE } from "../../webapp/src/canvas/deckLayout";
import { rowDeckContent } from "../../webapp/src/decks/rowDeckContent";
import { DiagramSlide } from "../../webapp/src/slides/DiagramSlide";
import { ClassesSlide, ExtractionSlide, RoutingSlide } from "./slides/DetailSlides";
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

export default content;
