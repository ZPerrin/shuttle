// src/drawing/drawingSidecar.ts
/** One drawn element's drill-down: the run of deck slides it opens. */
export type DrawingBinding = { slideIds: string[] };
export type DrawingBindings = Record<string, DrawingBinding>;

/** Excalidraw scene JSON is opaque to shuttle beyond the elements array. */
export type DrawingScene = { elements: unknown[] } & Record<string, unknown>;

export type DeckDrawing = {
  version: 1;
  scene: DrawingScene;
  bindings: DrawingBindings;
};

/** Dev-server endpoint for reading/writing a deck's drawing sidecars. */
export const DECK_DRAWING_ENDPOINT = "/__shuttle/deck-drawing";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Null when valid; otherwise the human-readable reason (plugin 400 body). */
export function validateDeckDrawing(value: unknown): string | null {
  if (!isRecord(value)) return "not an object";
  if (value.version !== 1) return "unsupported version";
  if (!isRecord(value.scene) || !Array.isArray(value.scene.elements)) {
    return "scene must have an elements array";
  }
  if (!isRecord(value.bindings)) return "bindings must be an object";
  for (const [elementId, binding] of Object.entries(value.bindings)) {
    if (
      !isRecord(binding) ||
      !Array.isArray(binding.slideIds) ||
      !binding.slideIds.every((id) => typeof id === "string")
    ) {
      return `binding "${elementId}" must have slideIds: string[]`;
    }
  }
  return null;
}

export function parseDeckDrawing(value: unknown): DeckDrawing {
  const reason = validateDeckDrawing(value);
  if (reason) throw new Error(`invalid deck drawing: ${reason}`);
  return value as DeckDrawing;
}
