/**
 * The committed packing posture for a deck: decks/<id>/deck.export.json.
 * Absent sidecar or absent kind means pass-through — the build inlines the
 * committed bytes unchanged. Validation is pure so the dev endpoint, the
 * build plugin, and the tests share one gate.
 */
export type ImagePacking = { codec: "webp" | "avif"; quality: number };
export type AudioPacking = { codec: "aac" | "opus"; bitrate: number };
export type VideoPacking = { codec: "h264" | "vp9"; crf: number; maxHeight: number };

export type ExportSettings = {
  version: 1;
  image?: ImagePacking;
  audio?: AudioPacking;
  video?: VideoPacking;
};

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  version: 1,
  image: { codec: "webp", quality: 80 },
  audio: { codec: "aac", bitrate: 64 },
  video: { codec: "h264", crf: 26, maxHeight: 540 },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

function parseImage(value: unknown): ImagePacking | null {
  if (!isRecord(value)) return null;
  if (value.codec !== "webp" && value.codec !== "avif") return null;
  if (!inRange(value.quality, 1, 100)) return null;
  return { codec: value.codec, quality: value.quality };
}

function parseAudio(value: unknown): AudioPacking | null {
  if (!isRecord(value)) return null;
  if (value.codec !== "aac" && value.codec !== "opus") return null;
  if (!inRange(value.bitrate, 32, 320)) return null;
  return { codec: value.codec, bitrate: value.bitrate };
}

function parseVideo(value: unknown): VideoPacking | null {
  if (!isRecord(value)) return null;
  if (value.codec !== "h264" && value.codec !== "vp9") return null;
  if (!inRange(value.crf, 0, 51)) return null;
  if (!inRange(value.maxHeight, 144, 2160)) return null;
  return { codec: value.codec, crf: value.crf, maxHeight: value.maxHeight };
}

/**
 * Null means the value is not a usable sidecar; callers warn and fall back
 * to pass-through. A valid sidecar may still omit kinds (pass-through per kind).
 */
export function parseExportSettings(value: unknown): ExportSettings | null {
  if (!isRecord(value) || value.version !== 1) return null;
  const settings: ExportSettings = { version: 1 };
  if (value.image !== undefined) {
    const image = parseImage(value.image);
    if (!image) return null;
    settings.image = image;
  }
  if (value.audio !== undefined) {
    const audio = parseAudio(value.audio);
    if (!audio) return null;
    settings.audio = audio;
  }
  if (value.video !== undefined) {
    const video = parseVideo(value.video);
    if (!video) return null;
    settings.video = video;
  }
  return settings;
}
