import { createElement } from "react";
import type { DeckContent } from "../../webapp/src/decks/types";
import { rowDeckContent } from "../../webapp/src/decks/rowDeckContent";
import { BounceSlide } from "./slides/BounceSlide";
import { PlasmaSlide } from "./slides/PlasmaSlide";
import { LifeSlide } from "./slides/LifeSlide";
// shuttle:scaffold-imports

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
  // shuttle:scaffold-slides
];

const content: DeckContent = rowDeckContent(definitions);

export default content;
