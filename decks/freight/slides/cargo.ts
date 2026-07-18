/**
 * The cargo hold: every binary asset freight carries, imported so Vite owns
 * the bytes. In dev these URLs resolve to plain HTTP paths; in the exported
 * single-file artifact Vite inlines them as base64 data: URIs. Nothing
 * downstream is allowed to care which form it got — weigh and decode through
 * fetch(url), never by parsing the URL.
 */
import chimeUrl from "../assets/chime.m4a";
import dunesUrl from "../assets/plate-dunes.webp";
import orbUrl from "../assets/plate-orb.webp";
import ridgelineUrl from "../assets/plate-ridgeline.webp";
import reelUrl from "../assets/reel.mp4";
import motionGifUrl from "../assets/scale-motion.gif";
import motionMp4Url from "../assets/scale-motion.mp4";
import platePngUrl from "../assets/scale-plate.png";
import plateWebpUrl from "../assets/scale-plate.webp";
import toneM4aUrl from "../assets/scale-tone.m4a";
import toneWavUrl from "../assets/scale-tone.wav";

export type CargoItem = {
  id: string;
  /** Filename as committed on the bench. */
  file: string;
  /** Codec/container spec line, sans weight — weight is always measured. */
  spec: string;
  /** Bundled URL (http: in dev, data: in the exported artifact). */
  url: string;
};

export const REEL: CargoItem = {
  id: "reel",
  file: "reel.mp4",
  spec: "H.264 · 720×450 · 24 fps · CRF 28",
  url: reelUrl,
};

/** Stable single-item list so hooks keyed on array identity stay quiet. */
export const REEL_ONLY: CargoItem[] = [REEL];

/** Content cargo with a museum-label title for the plates gallery. */
export type PlateItem = CargoItem & { title: string };

/** The plates: image cargo carried as content, packed per the doctrine. */
export const PLATES: PlateItem[] = [
  {
    id: "ridgeline",
    file: "plate-ridgeline.webp",
    title: "Plate I — Ridgeline",
    spec: "WebP · q80 · 640×400",
    url: ridgelineUrl,
  },
  {
    id: "orb",
    file: "plate-orb.webp",
    title: "Plate II — Halftone Orb",
    spec: "WebP · q80 · 640×400",
    url: orbUrl,
  },
  {
    id: "dunes",
    file: "plate-dunes.webp",
    title: "Plate III — Dunes",
    spec: "WebP · q80 · 640×400",
    url: dunesUrl,
  },
];

/** The chime: sound cargo carried as content, packed per the doctrine. */
export const CHIME: CargoItem = {
  id: "chime",
  file: "chime.m4a",
  spec: "AAC · 64 kbps · mono",
  url: chimeUrl,
};

/** Stable single-item list so hooks keyed on array identity stay quiet. */
export const CHIME_ONLY: CargoItem[] = [CHIME];

/**
 * A comparison pair on the scale: the same master encoded twice. The heavy
 * form is a deliberate exhibit, committed so the scale can weigh it honestly.
 */
export type ScalePair = {
  id: string;
  /** Row label: what the specimen is. */
  kind: string;
  /** The identical source both crates were packed from. */
  master: CargoItem;
  compressed: CargoItem;
};

export const SCALE_PAIRS: ScalePair[] = [
  {
    id: "motion",
    kind: "motion",
    master: {
      id: "motion-gif",
      file: "scale-motion.gif",
      spec: "GIF · 128 colors",
      url: motionGifUrl,
    },
    compressed: {
      id: "motion-mp4",
      file: "scale-motion.mp4",
      spec: "H.264 · CRF 26",
      url: motionMp4Url,
    },
  },
  {
    id: "image",
    kind: "image",
    master: {
      id: "plate-png",
      file: "scale-plate.png",
      spec: "PNG · 640×400",
      url: platePngUrl,
    },
    compressed: {
      id: "plate-webp",
      file: "scale-plate.webp",
      spec: "WebP · q80",
      url: plateWebpUrl,
    },
  },
  {
    id: "sound",
    kind: "sound",
    master: {
      id: "tone-wav",
      file: "scale-tone.wav",
      spec: "WAV · PCM · 22,050 Hz",
      url: toneWavUrl,
    },
    compressed: {
      id: "tone-m4a",
      file: "scale-tone.m4a",
      spec: "AAC · 64 kbps",
      url: toneM4aUrl,
    },
  },
];

/** Every scale specimen, flattened for the weigh-in hook. */
export const SCALE_CARGO: CargoItem[] = SCALE_PAIRS.flatMap((pair) => [
  pair.master,
  pair.compressed,
]);
