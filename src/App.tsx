import { lazy, Suspense, useCallback, useEffect, useMemo, useRef } from "react";
import { parseCanvasAddress, serializeCanvasAddress, type CanvasSceneAddress } from "./app/canvasAddress";
import { applyTheme, loadTheme } from "./app/theme";
import { composeCanvasScene } from "./decks/canvasScene";
import {
  DEFAULT_DECK_ID,
  EXPORTED_DECK_ID,
  getDeck,
  getRegisteredDecks,
} from "./decks/registry";
import type { Deck } from "./decks/types";
import { CanvasScene } from "./scenes/CanvasScene";
import { NoticeLayer } from "./app/notices";

// A drag emits a viewport change per pointer tick. Writing history on each one
// trips Safari's ~100-writes-per-10s cap, which throws and unmounts the app.
// Coalesce the URL sync with a trailing debounce so a drag lands one write.
const URL_SYNC_DEBOUNCE_MS = 150;

// Dev-only Excalidraw authoring surface. The DEV ternary folds to null in
// production builds, dropping the dynamic import (and Excalidraw) entirely —
// singlefile artifacts would otherwise inline the lazy chunk.
const DrawingSurface = import.meta.env.DEV
  ? lazy(() =>
      import("./drawing/DrawingSurface").then((module) => ({
        default: module.DrawingSurface,
      })),
    )
  : null;

export function App({ deck: injectedDeck }: { deck?: Deck } = {}) {
  const registeredDecks = useMemo(() => getRegisteredDecks(), []);
  const activeDeck = useMemo(
    () => {
      if (injectedDeck) {
        return injectedDeck;
      }

      if (EXPORTED_DECK_ID) {
        return getDeck(EXPORTED_DECK_ID) ?? getDeck(DEFAULT_DECK_ID)!;
      }

      return composeCanvasScene(registeredDecks);
    },
    [injectedDeck, registeredDecks],
  );
  // Canvas addresses parse once at boot; changing address means a fresh load.
  const initialAddress = useMemo(() => parseCanvasAddress(window.location.search), []);
  const urlSyncTimerRef = useRef<number | null>(null);

  const syncAddressToUrl = useCallback((address: CanvasSceneAddress) => {
    const nextUrl = `${window.location.pathname}?${serializeCanvasAddress(address)}`;

    if (urlSyncTimerRef.current !== null) {
      window.clearTimeout(urlSyncTimerRef.current);
    }

    urlSyncTimerRef.current = window.setTimeout(() => {
      try {
        window.history.replaceState(null, "", nextUrl);
      } catch {
        // Last-resort guard: if a burst ever reaches the browser's history
        // rate limit, skip this write. The next settled change resyncs the URL.
      }
    }, URL_SYNC_DEBOUNCE_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (urlSyncTimerRef.current !== null) {
        window.clearTimeout(urlSyncTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    applyTheme(loadTheme());
  }, []);

  // ?draw=<deckId> boots the authoring surface instead of the canvas (dev only).
  const drawDeckId =
    DrawingSurface !== null
      ? new URLSearchParams(window.location.search).get("draw")
      : null;

  if (drawDeckId && DrawingSurface) {
    return (
      <Suspense fallback={null}>
        {/* The full-page ?draw= route has no camera-continuous preview to
            hand off to — a reload is the only sensible "exit" here. */}
        <DrawingSurface deckId={drawDeckId} onExit={() => window.location.reload()} />
      </Suspense>
    );
  }

  return (
    <>
      <CanvasScene
        deck={activeDeck}
        registeredDecks={registeredDecks}
        initialAddress={initialAddress}
        onAddressChange={syncAddressToUrl}
      />
      {/* One ephemeral notice layer over both scenes; the Export Palette posts
          its export-success line here. */}
      <NoticeLayer />
    </>
  );
}
