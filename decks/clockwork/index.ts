import { createElement } from "react";
import type { DeckContent } from "../../src/decks/types";
import type { SlideDefinition } from "../../src/slides/types";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../../src/canvas/deckLayout";
import { EpicyclesPlate } from "./slides/EpicyclesPlate";
import { EscapementPlate } from "./slides/EscapementPlate";
import { LinkagePlate } from "./slides/LinkagePlate";
import { TitlePlate } from "./slides/TitlePlate";
import { TrainPlate } from "./slides/TrainPlate";

const STEP = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;

const definitions = [
  {
    id: "clockwork-title",
    searchText:
      "CLOCKWORK machines drawn from math frontispiece meshing gears counter-rotate ratio pitch circle module plate manual",
    content: createElement(TitlePlate),
  },
  {
    id: "clockwork-train",
    searchText:
      "wheel train three gears teeth ratio RPM idler direction arrows stepper crank speed omega 1/N playground",
    content: createElement(TrainPlate),
  },
  {
    id: "clockwork-linkage",
    searchText:
      "four-bar linkage coupler curve Grashof crank rocker triple rocker drag ground pivots bar lengths trace spirograph toggle",
    content: createElement(LinkagePlate),
  },
  {
    id: "clockwork-escapement",
    searchText:
      "escapement pendulum period tick tock beats per minute BPM length gravity seconds escape wheel anchor pallet where time comes from",
    content: createElement(EscapementPlate),
  },
  {
    id: "clockwork-epicycles",
    searchText:
      "Fourier epicycles circles drawing series terms frequency DFT enough circles can draw anything gear outline closer",
    content: createElement(EpicyclesPlate),
  },
];

const slides: SlideDefinition[] = definitions.map((definition, index) => ({
  ...definition,
  x: index * STEP,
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
