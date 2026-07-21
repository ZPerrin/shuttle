// The Lab: every slide is a two-pane A/B bench — a shared frame (slides/Bench.tsx)
// around a swappable experiment. To spin up a new bench, follow README.md here.
import { createElement } from "react";
import type { DeckContent } from "../../src/decks/types";
import type { SlideDefinition } from "../../src/slides/types";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../../src/canvas/deckLayout";
import { VisualAttentionSlide } from "./slides/VisualAttentionSlide";
import { ChromeLabSlide } from "./slides/ChromeLabSlide";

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
];

const slides: SlideDefinition[] = definitions.map((definition, index) => ({
  ...definition,
  x: index * (CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP),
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
