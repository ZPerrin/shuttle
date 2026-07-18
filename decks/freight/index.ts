import { createElement } from "react";
import type { DeckContent } from "../../src/decks/types";
import type { SlideDefinition } from "../../src/slides/types";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../../src/canvas/deckLayout";
import { ChimeSlide } from "./slides/ChimeSlide";
import { DoctrineSlide } from "./slides/DoctrineSlide";
import { PlatesSlide } from "./slides/PlatesSlide";
import { ReelSlide } from "./slides/ReelSlide";

const STRIDE = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;

const definitions = [
  {
    id: "freight-doctrine",
    searchText:
      "packing list bill of materials export settings codec quality WebP AAC H.264 base64 four thirds master packed weights export button compress before you crate",
    content: createElement(DoctrineSlide),
  },
  {
    id: "freight-plates",
    searchText:
      "plates gallery image cargo PNG masters WebP packed ridgeline halftone orb dunes museum label thumbnails weights",
    content: createElement(PlatesSlide),
  },
  {
    id: "freight-chime",
    searchText:
      "chime audio cargo WAV master AAC packed waveform decoded samples ring play button Web Audio",
    content: createElement(ChimeSlide),
  },
  {
    id: "freight-reel",
    searchText:
      "reel video cargo H.264 master packed inline playback muted loop byte weight wire data URI",
    content: createElement(ReelSlide),
  },
];

const slides: SlideDefinition[] = definitions.map((definition, index) => ({
  ...definition,
  x: index * STRIDE,
  y: 0,
  width: CANVAS_SLIDE_SIZE.width,
  height: CANVAS_SLIDE_SIZE.height,
}));

const content: DeckContent = {
  slides,
  viewportTargets: slides.map((slide) => ({
    id: slide.id,
    x: slide.x + slide.width / 2,
    y: slide.y + slide.height / 2,
    scale: 1,
  })),
  slideRoute: slides.map((slide) => slide.id),
};

export default content;
