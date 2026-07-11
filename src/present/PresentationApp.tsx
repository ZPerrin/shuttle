import { useEffect, useMemo, useState } from "react";
import { DEFAULT_DECK_ID, EXPORTED_DECK_ID, getDeck } from "../decks/registry";
import type { Deck } from "../decks/types";
import { PresentationStage } from "../renderers/PresentationStage";

/** Route stops that resolve to real scenes; an emptied route falls back to
 * authored order so a shared deck never renders blank. */
export function presentationStops(deck: Deck): string[] {
  const sceneIds = new Set(deck.scenes.map((scene) => scene.id));
  const routed = deck.route.filter((sceneId) => sceneIds.has(sceneId));

  return routed.length > 0 ? routed : deck.scenes.map((scene) => scene.id);
}

export function PresentationApp({ deck: injectedDeck }: { deck?: Deck } = {}) {
  const deck = useMemo(
    () => injectedDeck ?? getDeck(EXPORTED_DECK_ID ?? DEFAULT_DECK_ID) ?? getDeck(DEFAULT_DECK_ID)!,
    [injectedDeck],
  );
  const stops = useMemo(() => presentationStops(deck), [deck]);
  const scenesById = useMemo(
    () => new Map(deck.scenes.map((scene) => [scene.id, scene])),
    [deck],
  );
  const [stopIndex] = useState(0);

  useEffect(() => {
    document.title = deck.title;
  }, [deck.title]);

  const scene = scenesById.get(stops[stopIndex]);

  return (
    <main className="presentation-shell" aria-label="Presentation">
      <PresentationStage scene={scene} />
    </main>
  );
}
