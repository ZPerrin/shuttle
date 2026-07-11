import { useCallback, useEffect, useMemo, useState } from "react";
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
  const [stopIndex, setStopIndex] = useState(0);

  const goToStop = useCallback(
    (index: number) => {
      setStopIndex(Math.min(Math.max(index, 0), stops.length - 1));
    },
    [stops.length],
  );

  useEffect(() => {
    document.title = deck.title;
  }, [deck.title]);

  useEffect(() => {
    function isInteractiveTarget(target: EventTarget | null): boolean {
      return (
        target instanceof HTMLElement &&
        (target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement ||
          target instanceof HTMLSelectElement ||
          target instanceof HTMLButtonElement ||
          target.closest('[role="button"]') !== null ||
          target.isContentEditable)
      );
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (isInteractiveTarget(event.target)) {
        return;
      }

      switch (event.key) {
        case "ArrowRight":
        case "PageDown":
          setStopIndex((current) => Math.min(current + 1, stops.length - 1));
          break;
        case " ":
          setStopIndex((current) =>
            event.shiftKey ? Math.max(current - 1, 0) : Math.min(current + 1, stops.length - 1),
          );
          break;
        case "ArrowLeft":
        case "PageUp":
          setStopIndex((current) => Math.max(current - 1, 0));
          break;
        case "Home":
          setStopIndex(0);
          break;
        case "End":
          setStopIndex(stops.length - 1);
          break;
        default:
          return;
      }

      event.preventDefault();
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [stops.length]);

  const scene = scenesById.get(stops[stopIndex]);

  return (
    <main className="presentation-shell" aria-label="Presentation">
      <PresentationStage scene={scene} />
    </main>
  );
}
