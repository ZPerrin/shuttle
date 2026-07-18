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
      "export deck single HTML file compression settings codec quality WebP AAC H.264 base64 source compressed sizes export button",
    content: createElement(DoctrineSlide),
  },
  {
    id: "freight-plates",
    searchText:
      "embedded images PNG WebP compressed gallery ridgeline halftone orb dunes thumbnails sizes",
    content: createElement(PlatesSlide),
  },
  {
    id: "freight-chime",
    searchText:
      "embedded audio WAV AAC compressed chime waveform decoded samples ring play button Web Audio",
    content: createElement(ChimeSlide),
  },
  {
    id: "freight-reel",
    searchText:
      "embedded video MP4 H.264 compressed reel inline playback muted loop data URI src",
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
