import { createElement } from "react";
import type { DeckContent } from "../../src/decks/types";
import type { SlideDefinition } from "../../src/slides/types";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../../src/canvas/deckLayout";
import { ChimeSlide } from "./slides/ChimeSlide";
import { DoctrineSlide } from "./slides/DoctrineSlide";
import { PlatesSlide } from "./slides/PlatesSlide";
import { ReelSlide } from "./slides/ReelSlide";
import { ScaleSlide } from "./slides/ScaleSlide";

const STRIDE = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;

const definitions = [
  {
    id: "freight-doctrine",
    searchText:
      "Freight packing doctrine placard compression posture WebP AAC m4a H.264 MP4 authoring time base64 four thirds rule data URI budget",
    content: createElement(DoctrineSlide),
  },
  {
    id: "freight-reel",
    searchText:
      "reel video cargo bundled MP4 H.264 inline playback muted loop byte weight wire format data URI proof",
    content: createElement(ReelSlide),
  },
  {
    id: "freight-plates",
    searchText:
      "plates gallery raster cargo unpacked ridgeline halftone orb dunes museum label WebP thumbnails crossfade Ken Burns bundled images zero requests",
    content: createElement(PlatesSlide),
  },
  {
    id: "freight-chime",
    searchText:
      "chime AAC m4a audio sound waveform decoded samples ring play button Web Audio round-trip playhead",
    content: createElement(ChimeSlide),
  },
  {
    id: "freight-scale",
    searchText:
      "scale comparison PNG WebP WAV M4A GIF MP4 same cargo two crates measured bytes bars savings",
    content: createElement(ScaleSlide),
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
