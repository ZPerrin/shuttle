import { createElement } from "react";
import type { DeckContent } from "../../webapp/src/decks/types";
import { rowDeckContent } from "../../webapp/src/decks/rowDeckContent";
import { EpicyclesPlate } from "./slides/EpicyclesPlate";
import { EscapementPlate } from "./slides/EscapementPlate";
import { LinkagePlate } from "./slides/LinkagePlate";
import { TitlePlate } from "./slides/TitlePlate";
import { TrainPlate } from "./slides/TrainPlate";
// shuttle:scaffold-imports

const definitions = [
  {
    id: "clockwork-title",
    searchText:
      "CLOCKWORK machines built from math meshing gears counter-rotate ratio pitch circle module five plates",
    content: createElement(TitlePlate),
  },
  {
    id: "clockwork-train",
    searchText:
      "wheel train three gears teeth ratio RPM idler direction arrows stepper crank speed omega 1/N",
    content: createElement(TrainPlate),
  },
  {
    id: "clockwork-linkage",
    searchText:
      "four-bar linkage coupler curve Grashof crank rocker triple rocker drag ground pivots bar lengths trace toggle",
    content: createElement(LinkagePlate),
  },
  {
    id: "clockwork-escapement",
    searchText:
      "escapement pendulum period tick tock beats per minute BPM length gravity seconds escape wheel anchor pallet one tooth per swing",
    content: createElement(EscapementPlate),
  },
  {
    id: "clockwork-epicycles",
    searchText:
      "Fourier epicycles circles drawing series terms frequency DFT rotating circle gear outline closer",
    content: createElement(EpicyclesPlate),
  },
  // shuttle:scaffold-slides
];

const content: DeckContent = rowDeckContent(definitions);

export default content;
