import { createElement } from "react";
import type { DeckContent } from "../../src/decks/types";
import type { SlideDefinition } from "../../src/slides/types";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../../src/canvas/deckLayout";

const STRIDE = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;

const definitions = [
  {
    id: "freight-doctrine",
    searchText:
      "Freight packing doctrine placard compression posture WebP AAC m4a H.264 MP4 authoring time base64 four thirds rule data URI budget",
    content: createElement("div", null, "Doctrine — under authoring"),
  },
  {
    id: "freight-reel",
    searchText:
      "reel video cargo bundled MP4 H.264 inline playback muted loop byte weight wire format data URI proof",
    content: createElement("div", null, "Reel — under authoring"),
  },
  {
    id: "freight-scale",
    searchText:
      "scale comparison PNG WebP WAV M4A GIF MP4 same cargo two crates measured bytes bars savings",
    content: createElement("div", null, "Scale — under authoring"),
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
