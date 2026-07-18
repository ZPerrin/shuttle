import { useCallback, useEffect, useMemo, useRef } from "react";
import { parseCanvasAddress } from "./app/canvasAddress";
import { applyTheme, loadTheme } from "./app/theme";
import { composeCanvasScene } from "./decks/canvasScene";
import {
  DEFAULT_DECK_ID,
  EXPORTED_DECK_ID,
  getDeck,
  getRegisteredDecks,
} from "./decks/registry";
import type { Deck } from "./decks/types";
import { CanvasScene, type CanvasSceneAddress } from "./scenes/CanvasScene";
import { NoticeLayer } from "./app/notices";

// A drag emits a viewport change per pointer tick. Writing history on each one
// trips Safari's ~100-writes-per-10s cap, which throws and unmounts the app.
// Coalesce the URL sync with a trailing debounce so a drag lands one write.
const URL_SYNC_DEBOUNCE_MS = 150;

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
    const params = new URLSearchParams();
    params.set("presentation", address.presentationId);
    params.set("deck", address.deckId);
    params.set("slide", address.slideId);

    if (address.frameId) {
      params.set("frame", address.frameId);
    }

    if (address.viewMode) {
      params.set("view", address.viewMode);
    }

    params.set("layout", address.deckLayoutMode);
    params.set("x", String(Math.round(address.x)));
    params.set("y", String(Math.round(address.y)));
    params.set("scale", String(Math.round(address.scale * 100) / 100));
    const nextUrl = `${window.location.pathname}?${params.toString()}`;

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
