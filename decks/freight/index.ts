import { createElement } from "react";
import type { DeckContent } from "../../webapp/src/decks/types";
import { rowDeckContent } from "../../webapp/src/decks/rowDeckContent";
import { ChimeSlide } from "./slides/ChimeSlide";
import { DoctrineSlide } from "./slides/DoctrineSlide";
import { GifSlide } from "./slides/GifSlide";
import { ReelSlide } from "./slides/ReelSlide";
import { StillSlide } from "./slides/StillSlide";
// shuttle:scaffold-imports

// Progressive media showcase: the doctrine intro, then one embed per medium in
// increasing stillness — video, an animated GIF loop, a still frame, and the
// chime last.
const definitions = [
  {
    id: "freight-doctrine",
    searchText:
      "export deck single HTML file compression settings codec quality WebP AAC H.264 base64 source compressed sizes export button",
    content: createElement(DoctrineSlide),
  },
  {
    id: "freight-reel",
    searchText:
      "embedded video MP4 H.264 AAC compressed reel fractal mandelbrot zoom ethereal ambient music soundtrack inline playback loop data URI play pause sound",
    content: createElement(ReelSlide),
  },
  {
    id: "freight-gif",
    searchText:
      "embedded animated GIF loop fractal mandelbrot short clip motion inline data URI pass-through no codec",
    content: createElement(GifSlide),
  },
  {
    id: "freight-still",
    searchText:
      "embedded image PNG WebP compressed still frame fractal mandelbrot seahorse spiral gallery crossfade sizes",
    content: createElement(StillSlide),
  },
  {
    id: "freight-chime",
    searchText:
      "embedded audio WAV AAC compressed chime waveform decoded samples ring play button Web Audio",
    content: createElement(ChimeSlide),
  },
  // shuttle:scaffold-slides
];

const content: DeckContent = rowDeckContent(definitions);

export default content;
