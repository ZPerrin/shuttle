import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_DECK_ID, EXPORTED_DECK_ID, getDeck } from "../decks/registry";
import type { Deck } from "../decks/types";
import { isTextEntryTarget } from "../lib/dom";
import { PresentationScene } from "../scenes/PresentationScene";
import { PresentationTouchControls, usePresentationSwipe } from "./PresentationTouchControls";
import { DrilldownContext } from "../slides/drilldownContext";
import {
  drilldownKeyAction,
  startDrilldownRun,
  stepDrilldownRun,
  type DrilldownRunState,
} from "../slides/drilldownRun";

const CONTROLS_IDLE_MS = 2500;

/**
 * A diagram drill-down in progress, plus the route stop to return to when it
 * ends (X, Escape, or either end of the corridor) — the artifact-host twin
 * of `CanvasScene`'s `DrilldownSubject`, over the same `drilldownRun.ts`
 * reducer so the two hosts can't drift apart. `returnStopIndex` rather than
 * a return slide id: this host already keys the deck's route by index, and
 * the diagram slide a run started from is always a route stop.
 *
 * Captured once at `beginDrilldownRun` and never updated as the run walks —
 * unlike `CanvasScene`, which recaptures its return slide from whatever is
 * currently presented. A nested run (a run target that is itself a bound
 * diagram) would therefore pop out to the ORIGINAL diagram here but to the
 * INNER one on the canvas scene — a real asymmetry, pinned by a test below
 * rather than fixed, since no drill-down target authored today is itself a
 * bound diagram (P6 review defect 7).
 */
type DrilldownSubject = DrilldownRunState & { returnStopIndex: number };

/** Route stops that resolve to real slides; an emptied route falls back to
 * authored order so a shared deck never renders blank. */
function presentationStops(deck: Deck): string[] {
  const slideIds = new Set(deck.slides.map((slide) => slide.id));
  const routed = deck.slideRoute.filter((slideId) => slideIds.has(slideId));

  return routed.length > 0 ? routed : deck.slides.map((slide) => slide.id);
}

function isSlideInteractiveTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    target.closest(".presentation-scene") !== null &&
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
  // Run targets resolve against `slidesById` (the deck's full materialized
  // `slides` array), never against `stops` (the route) — a borrowed slide a
  // run walks through may sit off-route as an orphan (see
  // `docs/specs/2026-07-24-final-polish-spec.md` P6's cross-deck grounding).
  const [drilldown, setDrilldown] = useState<DrilldownSubject | null>(null);

  const goToStop = useCallback(
    (index: number) => {
      setStopIndex(Math.min(Math.max(index, 0), stops.length - 1));
    },
    [stops.length],
  );

  /** Pop a run back out to the diagram stop it started from — X, Escape,
   *  or either end of the corridor. Mirrors `CanvasScene`'s
   *  `exitDrilldownRun`: presenting the return stop is ordinary route
   *  navigation, not a bespoke close. */
  const exitDrilldownRun = useCallback(() => {
    if (!drilldown) {
      return;
    }
    setStopIndex(drilldown.returnStopIndex);
    setDrilldown(null);
  }, [drilldown]);

  /** Walk the active run by `delta` (arrow keys, Space, PageUp/PageDown).
   *  `stepDrilldownRun` reports "exit" for a step past either end; a run
   *  slide id that no longer resolves against the full slide set exits the
   *  same way rather than stranding the corridor. */
  const walkDrilldownRun = useCallback(
    (delta: number) => {
      if (!drilldown) {
        return;
      }

      const step = stepDrilldownRun(drilldown, delta);

      if (step.kind === "exit" || !slidesById.has(drilldown.runSlideIds[step.index])) {
        exitDrilldownRun();
        return;
      }

      setDrilldown({ ...drilldown, index: step.index });
    },
    [drilldown, exitDrilldownRun, slidesById],
  );

  /** The `DrilldownContext` channel a bound-element click calls: resolve
   *  the raw bound ids `DiagramSlide` forwards (P6 defect 4 — it no longer
   *  resolves them itself, since a binding may name a slide in another deck
   *  entirely) against this deck's own materialized `slides`, dropping
   *  whatever doesn't exist there, then switch the presented slide to the
   *  run's first survivor, remembering the current route stop as where a
   *  pop-out returns to. */
  const beginDrilldownRun = useCallback(
    (runSlideIds: string[]) => {
      const resolvedIds = runSlideIds.filter((id) => slidesById.has(id));
      const state = startDrilldownRun(resolvedIds);

      if (!state) {
        return;
      }

      setDrilldown({ ...state, returnStopIndex: stopIndex });
    },
    [slidesById, stopIndex],
  );

  const drilldownContextValue = useMemo(
    () => ({ startRun: beginDrilldownRun }),
    [beginDrilldownRun],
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
      // Same guard as the app URL sync: skip a write if the browser's
      // history rate limit ever trips; the next stop change resyncs.
    }
  }, [stopIndex, stops]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      // A drill-down run owns the whole navigation key set while active —
      // checked ahead of `isSlideInteractiveTarget` so a focused button
      // inside the presented slide can't swallow the corridor's own keys
      // and strand the operator with no route controls to fall back on
      // (P6 defect 1 — this host's `isSlideInteractiveTarget` used to gate
      // this branch too, matching buttons and `[role="button"]` it should
      // only exempt outside a run). Only text entry is exempt here — typing
      // in a bound slide's own field keeps its own arrow/Escape handling,
      // exactly `CanvasScene`'s `isTextEntryTarget` guard. `drilldownKeyAction`
      // is the one key-to-action table both hosts share (P6 defect 3): X and
      // Escape pop out instead of doing nothing (this host previously had no
      // Escape binding at all), the arrows/paging keys walk the run, and
      // Home/End/ArrowUp/ArrowDown are swallowed rather than jumping or
      // leaking to a foreign deck.
      if (drilldown) {
        if (isTextEntryTarget(event.target)) {
          return;
        }

        const action = drilldownKeyAction(event.key, event.shiftKey);

        if (!action) {
          return;
        }

        event.preventDefault();

        switch (action.kind) {
          case "walk":
            walkDrilldownRun(action.delta);
            return;
          case "exit":
            exitDrilldownRun();
            return;
          case "block":
            return;
        }
      }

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
        case "x":
        case "X":
        case "Escape":
          // Outside a run there is no other surface in a compiled artifact
          // to dismiss (no palette, no expanded deck — nothing else peels),
          // so these are left unhandled rather than captured into a no-op:
          // Escape keeps its browser-default meaning (e.g. exiting
          // fullscreen) instead of being silently swallowed.
          return;
        default:
          return;
      }

      event.preventDefault();
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [drilldown, exitDrilldownRun, stops.length, walkDrilldownRun]);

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

  // Outside a run, the presented slide is the current route stop; inside
  // one, it's the run's current slide resolved against the full
  // materialized slide set (`slidesById`), not `stops` — a borrowed slide a
  // run walks through may sit off-route.
  const presentedSlideId = drilldown ? drilldown.runSlideIds[drilldown.index] : stops[stopIndex];
  const slide = slidesById.get(presentedSlideId);
  const progressIndex = drilldown ? drilldown.index : stopIndex;
  const progressLength = drilldown ? drilldown.runSlideIds.length : stops.length;
  const showPresentationControls = progressLength > 1;
  const canGoPrevious = progressIndex > 0;
  const canGoNext = progressIndex < progressLength - 1;
  const previousControlLabel = drilldown ? "Previous slide" : "Previous stop";
  const nextControlLabel = drilldown ? "Next slide" : "Next stop";
  const goToPrevious = useCallback(
    () => (drilldown ? walkDrilldownRun(-1) : goToStop(stopIndex - 1)),
    [drilldown, goToStop, stopIndex, walkDrilldownRun],
  );
  const goToNext = useCallback(
    () => (drilldown ? walkDrilldownRun(1) : goToStop(stopIndex + 1)),
    [drilldown, goToStop, stopIndex, walkDrilldownRun],
  );
  const exitPresentation = useCallback(() => {
    if (drilldown) {
      exitDrilldownRun();
      return;
    }

    if (window.history.length > 1) {
      window.history.back();
      return;
    }

    goToStop(0);
  }, [drilldown, exitDrilldownRun, goToStop]);
  const swipeHandlers = usePresentationSwipe({
    canGoPrevious,
    canGoNext,
    onPrevious: goToPrevious,
    onNext: goToNext,
  });

  return (
    <DrilldownContext.Provider value={drilldownContextValue}>
      <main
        ref={shellRef}
        className="presentation-shell"
        aria-label="Presentation"
        data-idle={isIdle ? "true" : "false"}
        tabIndex={-1}
        {...swipeHandlers}
      >
        <PresentationScene slide={slide} isActive />
        {showPresentationControls && (
          <nav className="presentation-controls" aria-label="Presentation controls">
            <button
              type="button"
              aria-label={previousControlLabel}
              disabled={progressIndex === 0}
              onClick={goToPrevious}
            >
              ‹
            </button>
            <p className="presentation-progress">
              {progressIndex + 1} / {progressLength}
            </p>
            <button
              type="button"
              aria-label={nextControlLabel}
              disabled={progressIndex === progressLength - 1}
              onClick={goToNext}
            >
              ›
            </button>
          </nav>
        )}
        <PresentationTouchControls
          progressLabel={`${progressIndex + 1} / ${progressLength}`}
          previousLabel={previousControlLabel}
          nextLabel={nextControlLabel}
          canGoPrevious={canGoPrevious}
          canGoNext={canGoNext}
          onPrevious={goToPrevious}
          onNext={goToNext}
          onExit={exitPresentation}
        />
      </main>
    </DrilldownContext.Provider>
  );
}
