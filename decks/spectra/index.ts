import { createElement } from "react";
import type { DeckContent } from "../../src/decks/types";
import type { SlideDefinition } from "../../src/slides/types";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../../src/canvas/deckLayout";
import { AuroraSlide } from "./slides/AuroraSlide";
import { FlowSlide } from "./slides/FlowSlide";
import { PlasmaSlide } from "./slides/PlasmaSlide";
import { RosetteSlide } from "./slides/RosetteSlide";
import { TypeSlide } from "./slides/TypeSlide";

const STRIDE = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;

const definitions = [
  {
    id: "spectra-aurora",
    searchText:
      "aurora pure CSS gradients conic radial blend blur drift slow weather northern lights curtain ridge pointer tilt warm night sky",
    content: createElement(AuroraSlide),
  },
  {
    id: "spectra-flow",
    searchText:
      "flow field curl noise particles canvas 2D trails additive glow stir pointer current ink rivers luminous drift palette",
    content: createElement(FlowSlide),
  },
  {
    id: "spectra-rosette",
    searchText:
      "rosette guilloché guilloche engraving banknote linework epitrochoid spirograph seed shuffle new engraving wheel depth plate generative SVG",
    content: createElement(RosetteSlide),
  },
  {
    id: "spectra-plasma",
    searchText:
      "plasma WebGL fragment shader GLSL metaball blobs palette cycling iridescent vivid fullscreen quad fallback",
    content: createElement(PlasmaSlide),
  },
  {
    id: "spectra-type",
    searchText:
      "the browser painted all of this giant type glass panes parallax 3D perspective backdrop-filter refraction finale",
    content: createElement(TypeSlide),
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
