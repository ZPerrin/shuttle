import { createElement } from "react";
import type { DeckContent } from "../../src/decks/types";
import type { SceneDefinition } from "../../src/scenes/types";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../../src/workbench/canvasModel";
import { EpicyclesPlate } from "./scenes/EpicyclesPlate";
import { EscapementPlate } from "./scenes/EscapementPlate";
import { LinkagePlate } from "./scenes/LinkagePlate";
import { TitlePlate } from "./scenes/TitlePlate";
import { TrainPlate } from "./scenes/TrainPlate";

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

const scenes: SceneDefinition[] = definitions.map((definition, index) => ({
  ...definition,
  x: index * STEP,
  y: 0,
  width: CANVAS_SLIDE_SIZE.width,
  height: CANVAS_SLIDE_SIZE.height,
}));

const content: DeckContent = {
  scenes,
  cameraTargets: scenes.map((scene) => ({
    id: scene.id,
    x: scene.x + scene.width / 2,
    y: scene.y + scene.height / 2,
    scale: 1,
  })),
  route: scenes.map((scene) => scene.id),
};

export default content;
