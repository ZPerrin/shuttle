/**
 * The cargo hold: every binary master the freight deck carries, imported so
 * Vite owns the bytes. In dev these URLs serve the committed masters; in an
 * exported artifact the build has swapped them for packed bytes, so fetch(url)
 * weighs what actually shipped in both worlds. Nothing downstream parses the
 * URL — weigh and decode through fetch(url) only.
 */
import chimeUrl from "../assets/chime.wav";
import dunesUrl from "../assets/plate-dunes.png";
import orbUrl from "../assets/plate-orb.png";
import ridgelineUrl from "../assets/plate-ridgeline.png";
import reelUrl from "../assets/reel.mp4";

export type CargoItem = {
  id: string;
  /** Master filename as committed in decks/freight/assets. */
  file: string;
  /** Codec/container spec line for the master, sans weight — weight is measured. */
  spec: string;
  /** Bundled URL (master in dev, packed bytes in the exported artifact). */
  url: string;
};

/** Content cargo with a museum-label title for the plates gallery. */
export type PlateItem = CargoItem & { title: string };

/** The plates: image masters, packed to the image settings at export. */
export const PLATES: PlateItem[] = [
  {
    id: "ridgeline",
    file: "plate-ridgeline.png",
    title: "Plate I — Ridgeline",
    spec: "PNG master · 1280×800",
    url: ridgelineUrl,
  },
  {
    id: "orb",
    file: "plate-orb.png",
    title: "Plate II — Halftone Orb",
    spec: "PNG master · 1280×800",
    url: orbUrl,
  },
  {
    id: "dunes",
    file: "plate-dunes.png",
    title: "Plate III — Dunes",
    spec: "PNG master · 1280×800",
    url: dunesUrl,
  },
];

/** The chime: an audio master, packed to the audio settings at export. */
export const CHIME: CargoItem = {
  id: "chime",
  file: "chime.wav",
  spec: "WAV master · 44,100 Hz · mono",
  url: chimeUrl,
};

/** Stable single-item list so hooks keyed on array identity stay quiet. */
export const CHIME_ONLY: CargoItem[] = [CHIME];

/** The reel: a video master, packed to the video settings at export. */
export const REEL: CargoItem = {
  id: "reel",
  file: "reel.mp4",
  spec: "H.264 master · 960×540 · CRF 18",
  url: reelUrl,
};

/** Stable single-item list so hooks keyed on array identity stay quiet. */
export const REEL_ONLY: CargoItem[] = [REEL];

/** Every master in packing order: the deck's bill of materials. */
export const CARGO: CargoItem[] = [...PLATES, CHIME, REEL];
