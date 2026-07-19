import { createElement } from "react";
import type { DeckContent } from "../../src/decks/types";
import type { SlideDefinition } from "../../src/slides/types";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../../src/canvas/deckLayout";
import { BounceSlide } from "./slides/BounceSlide";
import { PlasmaSlide } from "./slides/PlasmaSlide";
import { LifeSlide } from "./slides/LifeSlide";

const STRIDE = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;

const definitions = [
  {
    id: "spectra-bounce",
    searchText:
      "spectra dvd bounce bouncing logo screensaver the office trope constant velocity corner hit wall reflect color flip drift waiting for the corner",
    content: createElement(BounceSlide),
  },
  {
    id: "spectra-plasma",
    searchText:
      "spectra plasma WebGL fragment shader GLSL metaball blobs palette cycling iridescent vivid fullscreen quad fallback",
    content: createElement(PlasmaSlide),
  },
  {
    id: "spectra-life",
    searchText:
      "spectra conway game of life cellular automaton emergence rule generations population soup glider blinker oscillator still life reseed restart glow tally paint",
    content: createElement(LifeSlide),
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
