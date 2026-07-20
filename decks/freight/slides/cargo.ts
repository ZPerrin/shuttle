/**
 * The cargo hold: every binary master the freight deck carries, imported so
 * Vite owns the bytes. In dev these URLs serve the committed masters; in an
 * exported artifact the build has swapped them for packed bytes, so fetch(url)
 * weighs what actually shipped in both worlds. Nothing downstream parses the
 * URL — weigh and decode through fetch(url) only.
 */
import chimeUrl from "../assets/chime.wav";
import loopUrl from "../assets/loop.gif";
import reelUrl from "../assets/reel.mp4";
import overviewUrl from "../assets/still-overview.png";
import seahorseUrl from "../assets/still-seahorse.png";
import spiralUrl from "../assets/still-spiral.png";

export type CargoItem = {
  id: string;
  /** Master filename as committed in decks/freight/assets. */
  file: string;
  /** Codec/container spec line for the master, sans weight — weight is measured. */
  spec: string;
  /** Bundled URL (master in dev, packed bytes in the exported artifact). */
  url: string;
};

/** Content cargo with a museum-label title for the stills gallery. */
export type StillItem = CargoItem & { title: string };

/** The video: an ffmpeg master, packed to the video settings at export. */
export const REEL: CargoItem = {
  id: "reel",
  file: "reel.mp4",
  spec: "H.264 + AAC · 640×400 · 20 s",
  url: reelUrl,
};

/** Stable single-item list so hooks keyed on array identity stay quiet. */
export const REEL_ONLY: CargoItem[] = [REEL];

/** The loop: an animated GIF master. GIF has no codec path, so it ships as-is. */
export const LOOP: CargoItem = {
  id: "loop",
  file: "loop.gif",
  spec: "GIF · 248×154 · looping",
  url: loopUrl,
};

/** Stable single-item list so hooks keyed on array identity stay quiet. */
export const LOOP_ONLY: CargoItem[] = [LOOP];

/** The stills: frames drawn from the fractal zoom, packed to image settings. */
export const STILLS: StillItem[] = [
  {
    id: "overview",
    file: "still-overview.png",
    title: "Still 01 — Full set",
    spec: "PNG · 1024×640",
    url: overviewUrl,
  },
  {
    id: "seahorse",
    file: "still-seahorse.png",
    title: "Still 02 — Seahorse Valley",
    spec: "PNG · 1024×640",
    url: seahorseUrl,
  },
  {
    id: "spiral",
    file: "still-spiral.png",
    title: "Still 03 — Spiral",
    spec: "PNG · 1024×640",
    url: spiralUrl,
  },
];

/** The chime: an audio master, packed to the audio settings at export. */
export const CHIME: CargoItem = {
  id: "chime",
  file: "chime.wav",
  spec: "WAV · 44,100 Hz · mono",
  url: chimeUrl,
};

/** Stable single-item list so hooks keyed on array identity stay quiet. */
export const CHIME_ONLY: CargoItem[] = [CHIME];

/** Every master in narrative order: the deck's bill of materials. */
export const CARGO: CargoItem[] = [REEL, LOOP, ...STILLS, CHIME];
