// Jack Prototypes: a bench for dialling in Jack's habit-panel light.
// Three test benches sharing one settings bank and one continuous parameter
// space: the head-to-head where it is dialled, the real-scale year wall in
// mock app chrome, and the live light/dark measurement that answers the
// sliders. The named treatments are presets, not modes.
import { createElement } from "react";
import type { DeckContent } from "../../webapp/src/decks/types";
import { rowDeckContent } from "../../webapp/src/decks/rowDeckContent";
import { TreatmentsSlide } from "./slides/Treatments";
import { YearWallSlide } from "./slides/YearWall";
import { UnlitDiagnosisSlide } from "./slides/UnlitDiagnosis";
// shuttle:scaffold-imports

const definitions = [
  {
    id: "jack-prototypes-treatments",
    searchText:
      "jack prototypes habit light treatments A/B two pane test bench sliders tuning continuous parameters preset keycap blueprint socket baseline shipped control habit panel jack cell size slider lens equivalence readout unlit delta L signed offset paper minesweeper skirt press travel corner radius bloom lit chroma rim edge shading anchor stable literal grid of lights lit unlit accent rule ink oklch tokens light dark theme no gradient chunky control panel grounded tactile switch not print density dense sparse copy to clipboard",
    content: createElement(TreatmentsSlide),
  },
  {
    id: "jack-prototypes-year-wall",
    searchText:
      "jack prototypes habit light year wall test bench 365 days 53 by 7 weekday grid 13px real scale in context mock app chrome hud crop marks lens strip day week month year lifetime datum callout reading habit light theme against dark theme seam drag squeeze readout authored width sliders tuning density dense sparse jack blueprint voice",
    content: createElement(YearWallSlide),
  },
  {
    id: "jack-prototypes-unlit-diagnosis",
    searchText:
      "jack prototypes habit light unlit cell diagnosis live measurement test bench minesweeper raised gray tile socket recess lightness delta oklch paper rule ink token swap edge lighting anchor stable literal convex concave lit from above below theme flip asymmetry disagreement why light theme fails dark works sliders crossing zero keycap holds baseline flips",
    content: createElement(UnlitDiagnosisSlide),
  },
  // shuttle:scaffold-slides
];

const content: DeckContent = rowDeckContent(definitions);

export default content;
