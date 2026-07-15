import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_DECK_ID, EXPORTED_DECK_ID, getDeck } from "../decks/registry";
import type { Deck } from "../decks/types";
import { PresentationStage } from "../renderers/PresentationStage";

const CONTROLS_IDLE_MS = 2500;

/** Route stops that resolve to real slides; an emptied route falls back to
 * authored order so a shared deck never renders blank. */
export function presentationStops(deck: Deck): string[] {
  const slideIds = new Set(deck.slides.map((slide) => slide.id));
  const routed = deck.route.filter((slideId) => slideIds.has(slideId));

  return routed.length > 0 ? routed : deck.slides.map((slide) => slide.id);
}

function isSlideInteractiveTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    target.closest(".presentation-stage") !== null &&
    (target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      target.isContentEditable ||
      target instanceof HTMLButtonElement ||
      target.closest('[role="button"]') !== null)
  );
}

function stopIndexFromHash(hash: string, stops: string[]): number {
  const match = hash.match(/^#stop-(.+)$/);
  const index = match ? stops.indexOf(decodeURIComponent(match[1])) : -1;

  return index >= 0 ? index : 0;
}

export function PresentationApp({ deck: injectedDeck }: { deck?: Deck } = {}) {
  const shellRef = useRef<HTMLElement>(null);
  const deck = useMemo(
    () => injectedDeck ?? getDeck(EXPORTED_DECK_ID ?? DEFAULT_DECK_ID) ?? getDeck(DEFAULT_DECK_ID)!,
    [injectedDeck],
  );
  const stops = useMemo(() => presentationStops(deck), [deck]);
  const slidesById = useMemo(
    () => new Map(deck.slides.map((slide) => [slide.id, slide])),
    [deck],
  );
  const [stopIndex, setStopIndex] = useState(() => stopIndexFromHash(window.location.hash, stops));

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
    shellRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const slideId = stops[stopIndex];

    if (!slideId) {
      return;
    }

    try {
      window.history.replaceState(null, "", `#stop-${encodeURIComponent(slideId)}`);
    } catch {
      // Same guard as the workbench URL sync: skip a write if the browser's
      // history rate limit ever trips; the next stop change resyncs.
    }
  }, [stopIndex, stops]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (isSlideInteractiveTarget(event.target)) {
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

  const [isIdle, setIdle] = useState(false);
  // React 19's useRef requires an explicit initial value.
  const idleTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    function wake() {
      setIdle(false);
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = window.setTimeout(() => setIdle(true), CONTROLS_IDLE_MS);
    }

    wake();
    window.addEventListener("pointermove", wake);
    window.addEventListener("keydown", wake);

    return () => {
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("keydown", wake);
      window.clearTimeout(idleTimerRef.current);
    };
  }, []);

  const slide = slidesById.get(stops[stopIndex]);

  return (
    <main
      ref={shellRef}
      className="presentation-shell"
      aria-label="Presentation"
      data-idle={isIdle ? "true" : "false"}
      tabIndex={-1}
    >
      <PresentationStage slide={slide} />
      <nav className="presentation-controls" aria-label="Presentation controls">
        <button
          type="button"
          aria-label="Previous stop"
          disabled={stopIndex === 0}
          onClick={() => goToStop(stopIndex - 1)}
        >
          ‹
        </button>
        <p className="presentation-progress">
          {stopIndex + 1} / {stops.length}
        </p>
        <button
          type="button"
          aria-label="Next stop"
          disabled={stopIndex === stops.length - 1}
          onClick={() => goToStop(stopIndex + 1)}
        >
          ›
        </button>
      </nav>
    </main>
  );
}
