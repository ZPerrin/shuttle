// Habit Light: a bench for judging Jack's habit-panel light treatments.
// Three slides, in the order they should be walked: the head-to-head bench,
// the real-scale year wall inside mock app chrome, and the light/dark
// diagnosis any candidate has to answer.
import { createElement } from "react";
import type { DeckContent } from "../../webapp/src/decks/types";
import { rowDeckContent } from "../../webapp/src/decks/rowDeckContent";
import { TreatmentsSlide } from "./slides/Treatments";
import { YearWallSlide } from "./slides/YearWall";
import { UnlitDiagnosisSlide } from "./slides/UnlitDiagnosis";
// shuttle:scaffold-imports

const definitions = [
  {
    id: "habit-light-treatments",
    searchText:
      "habit light treatments A/B two pane test bench baseline shipped blueprint native socket keycap habit panel jack lens day week month grid of lights lit unlit accent rule paper ink oklch tokens light dark theme flat fill hairline rim no gradient chunky control panel grounded tactile switch not print scale ladder 132px 52px 36px density dense sparse",
    content: createElement(TreatmentsSlide),
  },
  {
    id: "habit-light-year-wall",
    searchText:
      "habit light year wall 365 days 53 by 7 weekday grid 13px real scale in context mock app chrome hud crop marks lens strip day week month year lifetime datum callout reading habit light theme stacked over dark theme treatment switch density dense sparse jack blueprint voice",
    content: createElement(YearWallSlide),
  },
  {
    id: "habit-light-unlit-diagnosis",
    searchText:
      "habit light unlit cell diagnosis minesweeper raised gray tile socket recess lightness delta oklch paper rule paper-2 ink token swap edge lighting convex concave lit from above below theme flip asymmetry why light theme fails dark works baseline blueprint socket keycap",
    content: createElement(UnlitDiagnosisSlide),
  },
  // shuttle:scaffold-slides
];

const content: DeckContent = rowDeckContent(definitions);

export default content;
