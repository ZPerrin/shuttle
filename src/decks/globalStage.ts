import type { SceneDefinition } from "../scenes/types";
import {
  arrangeScenesAsDeckStack,
  CANVAS_SLIDE_SIZE,
  DECK_STACK_STRIDE,
} from "../workbench/canvasModel";
import type { Deck } from "./types";

export const GLOBAL_STAGE_ID = "global-stage";
export const GLOBAL_DECK_STRIDE = DECK_STACK_STRIDE;

/**
 * Project every registered deck into one spatial workbench. Deck-authored
 * geometry stays private to the package; the global stage owns the initial
 * arrangement and exposes each package as a collapsed stack.
 */
export function composeGlobalStage(decks: Deck[]): Deck {
  if (decks.length === 0) {
    throw new Error("The global stage needs at least one registered deck");
  }

  const seenSceneIds = new Set<string>();
  const scenes = decks.flatMap((deck, deckIndex) => {
    for (const scene of deck.scenes) {
      if (seenSceneIds.has(scene.id)) {
        throw new Error(
          `Scene id "${scene.id}" is duplicated across registered decks; global-stage scene ids must be unique`,
        );
      }
      seenSceneIds.add(scene.id);
    }

    return arrangeScenesAsDeckStack({
      scenes: deck.scenes.map((scene) => ({ ...scene, deckId: deck.id })),
      anchor: { x: 0, y: deckIndex * GLOBAL_DECK_STRIDE },
    });
  });
  const scenesById = new Map(scenes.map((scene) => [scene.id, scene]));
  const route = decks.flatMap((deck) => deck.route);

  return {
    id: GLOBAL_STAGE_ID,
    title: "Global stage",
    description: "Every registered Shuttle deck on one tactile canvas.",
    scenes,
    cameraTargets: scenes.map((scene) => ({
      id: scene.id,
      x: scene.x + scene.width / 2,
      y: scene.y + scene.height / 2,
      scale: 1,
    })),
    // Route membership is deck-authored (and sidecar-merged upstream):
    // scenes a deck leaves off its route stay orphans on the composed stage
    // instead of being re-appended as trailing stops.
    route: route.filter((sceneId) => scenesById.has(sceneId)),
  };
}
