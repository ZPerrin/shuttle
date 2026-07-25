// The Lab: every slide is a two-pane A/B test bench — a shared frame (the
// graduated ../../webapp/src/slides/TestBench.tsx) around a swappable
// experiment. To spin up a new test bench, follow README.md here.
import { createElement } from "react";
import type { DeckContent } from "../../webapp/src/decks/types";
import { rowDeckContent } from "../../webapp/src/decks/rowDeckContent";
import { VisualAttentionSlide } from "./slides/VisualAttentionSlide";
import { ChromeLabSlide } from "./slides/ChromeLabSlide";
import { SlideCardTreatmentsSlide } from "./slides/SlideCardTreatments";
// shuttle:scaffold-imports

const definitions = [
  {
    id: "the-lab-attention",
    searchText:
      "visual attention prototype A/B testbed two pane split field metaball waves color temperature red orange yellow green blue mouse comet hover focus click hotkey rail shelf drawer tuning sliders solidity cool distance wave reach propagation",
    content: createElement(VisualAttentionSlide),
  },
  {
    id: "the-lab-chrome",
    searchText:
      "chrome motion testbed A/B two pane rail shelf tab drawer tag control edge dock bottom right readout command settings mnemonic hotkey open close duration easing overshoot spring peek panel width folder capsule tuning sliders animation styling behavior drag reorder snap glom grip dock detach ghost",
    content: createElement(ChromeLabSlide),
  },
  {
    id: "the-lab-slide-card-treatments",
    searchText:
      "slide card treatments testbed A/B two pane playing card paper white nebulous warm paper themed panel pinned white ink border accent state active slide active deck hover stack lead dragging orphan corner tick dot stripe halo ring elevation shadow canvas theme light dark",
    content: createElement(SlideCardTreatmentsSlide),
  },
  // shuttle:scaffold-slides
];

const content: DeckContent = rowDeckContent(definitions);

export default content;
