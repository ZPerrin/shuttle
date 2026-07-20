import { createElement } from "react";
import type { DeckContent } from "../../src/decks/types";
import type { SlideDefinition } from "../../src/slides/types";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../../src/canvas/deckLayout";
import { ChimeSlide } from "./slides/ChimeSlide";
import { DoctrineSlide } from "./slides/DoctrineSlide";
import { GifSlide } from "./slides/GifSlide";
import { ReelSlide } from "./slides/ReelSlide";
import { StillSlide } from "./slides/StillSlide";

const STRIDE = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;

// Progressive media showcase: the doctrine intro, then one embed per medium in
// increasing stillness — video, an animated GIF loop, a still frame, and the
// chime last.
const definitions = [
  {
    id: "freight-doctrine",
    searchText:
      "export deck single HTML file compression settings codec quality WebP AAC H.264 base64 source compressed sizes export button",
    content: createElement(DoctrineSlide),
  },
  {
    id: "freight-reel",
    searchText:
      "embedded video MP4 H.264 AAC compressed reel fractal mandelbrot zoom ethereal ambient music soundtrack inline playback loop data URI play pause sound",
    content: createElement(ReelSlide),
  },
  {
    id: "freight-gif",
    searchText:
      "embedded animated GIF loop fractal mandelbrot short clip motion inline data URI pass-through no codec",
    content: createElement(GifSlide),
  },
  {
    id: "freight-still",
    searchText:
      "embedded image PNG WebP compressed still frame fractal mandelbrot seahorse spiral gallery crossfade sizes",
    content: createElement(StillSlide),
  },
  {
    id: "freight-chime",
    searchText:
      "embedded audio WAV AAC compressed chime waveform decoded samples ring play button Web Audio",
    content: createElement(ChimeSlide),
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
