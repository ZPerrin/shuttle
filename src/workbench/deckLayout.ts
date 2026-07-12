import type { Deck } from "../decks/types";
import type { SceneDefinition } from "../scenes/types";
import type { CameraFrame } from "./canvasModel";

export const DECK_LAYOUT_VERSION = 1;

export type DeckLayoutSidecar = {
  version: typeof DECK_LAYOUT_VERSION;
  route: string[];
  /** Reserved for a future deck-local authoring view; read-side only in v1. */
  scenes?: Record<string, { x: number; y: number }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Project the app's frame route into one deck's sidecar vocabulary: scene
 * ids in stop order, filtered to the deck's own scenes so a composed
 * global-stage route persists per deck. A scene with several route stops
 * collapses to its first stop (the sidecar has no frame concept).
 */
export function serializeDeckLayout({
  deck,
  frames,
  routeFrameIds,
}: {
  deck: Deck;
  frames: CameraFrame[];
  routeFrameIds: string[];
}): DeckLayoutSidecar {
  const sceneIdByFrameId = new Map(frames.map((frame) => [frame.id, frame.sceneId]));
  const deckSceneIds = new Set(deck.scenes.map((scene) => scene.id));
  const route: string[] = [];

  for (const frameId of routeFrameIds) {
    const sceneId = sceneIdByFrameId.get(frameId);

    if (sceneId && deckSceneIds.has(sceneId) && !route.includes(sceneId)) {
      route.push(sceneId);
    }
  }

  return { version: DECK_LAYOUT_VERSION, route };
}

/**
 * Merge a UI-owned sidecar over an authored deck. An unknown version or a
 * non-object sidecar warns and leaves the deck as authored; stale scene ids
 * drop silently; a missing route keeps the authored route.
 */
export function applyDeckLayout(deck: Deck, sidecar: unknown): Deck {
  if (!isRecord(sidecar) || sidecar.version !== DECK_LAYOUT_VERSION) {
    console.warn(
      `[shuttle] ignoring deck.layout.json for "${deck.id}": expected version ${DECK_LAYOUT_VERSION}`,
    );
    return deck;
  }

  const sceneIds = new Set(deck.scenes.map((scene) => scene.id));
  const route = Array.isArray(sidecar.route)
    ? sidecar.route.filter(
        (sceneId): sceneId is string => typeof sceneId === "string" && sceneIds.has(sceneId),
      )
    : deck.route;
  const overrides = isRecord(sidecar.scenes) ? sidecar.scenes : {};
  const scenes = deck.scenes.map((scene): SceneDefinition => {
    const override = overrides[scene.id];

    return isRecord(override) && typeof override.x === "number" && typeof override.y === "number"
      ? { ...scene, x: override.x, y: override.y }
      : scene;
  });

  return { ...deck, route, scenes };
}
