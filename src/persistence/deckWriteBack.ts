import type { DeckLayoutSidecar } from "../workbench/deckLayout";

export type WriteBackStatus = "off" | "on" | "error";

export const DECK_WRITE_DEBOUNCE_MS = 500;
export const DECK_LAYOUT_ENDPOINT = "/__shuttle/deck-layout";

let connected = false;
let status: WriteBackStatus = "off";
const statusListeners = new Set<() => void>();
const pendingLayouts = new Map<string, DeckLayoutSidecar>();
const writeTimers = new Map<string, number>();
// Writes chain onto one promise so debounced flushes never interleave.
let writeChain: Promise<void> = Promise.resolve();
let pageHideRegistered = false;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function setStatus(next: WriteBackStatus): void {
  if (status === next) {
    return;
  }

  status = next;
  for (const listener of statusListeners) {
    listener();
  }
}

export function isWriteBackConnected(): boolean {
  return connected;
}

export function getWriteBackStatus(): WriteBackStatus {
  return status;
}

export function subscribeWriteBackStatus(listener: () => void): () => void {
  statusListeners.add(listener);

  return () => {
    statusListeners.delete(listener);
  };
}

/**
 * Probe the dev server for the deck-layout write-back endpoint. Resolves
 * true when it answers; the connection lives in memory for the session only.
 */
export async function initWriteBack(): Promise<boolean> {
  let enabled = false;

  try {
    const response = await fetch(DECK_LAYOUT_ENDPOINT);
    // A static host may answer any path with the SPA fallback page (200,
    // HTML); only the dev endpoint's own JSON handshake counts.
    const payload: unknown = response.ok ? await response.json() : null;

    enabled = isRecord(payload) && payload.enabled === true;
  } catch {
    enabled = false;
  }

  connected = enabled;

  if (enabled) {
    setStatus("on");

    if (!pageHideRegistered) {
      pageHideRegistered = true;
      window.addEventListener("pagehide", flushPendingLayoutsOnPageHide);
    }
  }

  return enabled;
}

/**
 * Queue a debounced write of a deck's layout sidecar. A no-op until the
 * write-back endpoint is connected. A failed write keeps its layout pending;
 * any later flush retries it.
 */
export function persistDeckLayout(deckId: string, layout: DeckLayoutSidecar): void {
  if (!connected) {
    return;
  }

  pendingLayouts.set(deckId, layout);
  const timer = writeTimers.get(deckId);

  if (timer !== undefined) {
    window.clearTimeout(timer);
  }

  writeTimers.set(
    deckId,
    window.setTimeout(() => {
      writeTimers.delete(deckId);
      flushPendingLayouts();
    }, DECK_WRITE_DEBOUNCE_MS),
  );
}

function flushPendingLayouts(): void {
  writeChain = writeChain.then(async () => {
    if (!connected) {
      return;
    }

    for (const [deckId, layout] of [...pendingLayouts]) {
      if (writeTimers.has(deckId)) {
        // Still debouncing its own burst; its timer will flush it.
        continue;
      }

      try {
        const response = await fetch(DECK_LAYOUT_ENDPOINT, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ deckId, layout }),
        });

        if (!response.ok) {
          if (response.status === 404) {
            // The app never scaffolds deck folders.
            console.warn(
              `[shuttle] no "${deckId}" deck registered on the dev server; skipping write-back`,
            );
            // A commit may have queued a newer layout while this request was
            // in flight; only clear the entry if it is still the one just
            // handled — the newer layout's own timer flushes it.
            if (pendingLayouts.get(deckId) === layout) {
              pendingLayouts.delete(deckId);
            }
            continue;
          }

          throw new Error(`unexpected status ${response.status}`);
        }

        // Same guarded delete as the 404 branch above.
        if (pendingLayouts.get(deckId) === layout) {
          pendingLayouts.delete(deckId);
        }
        setStatus("on");
      } catch (error) {
        console.warn(`[shuttle] failed to write deck layout for "${deckId}"`, error);
        setStatus("error");
      }
    }
  });
}

/**
 * The page is going away: cancel the debounce and hand every pending layout
 * to the network with keepalive so the write survives the unload.
 */
function flushPendingLayoutsOnPageHide(): void {
  if (!connected) {
    return;
  }

  for (const timer of writeTimers.values()) {
    window.clearTimeout(timer);
  }
  writeTimers.clear();

  for (const [deckId, layout] of pendingLayouts) {
    void fetch(DECK_LAYOUT_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deckId, layout }),
      keepalive: true,
    }).catch(() => {
      // The page is unloading; there is no retry surface left.
    });
  }
  pendingLayouts.clear();
}

/** Test-only: drop the connection, pending writes, timers, and listeners. */
export function resetWriteBackForTests(): void {
  connected = false;
  status = "off";
  statusListeners.clear();
  pendingLayouts.clear();
  for (const timer of writeTimers.values()) {
    window.clearTimeout(timer);
  }
  writeTimers.clear();
  writeChain = Promise.resolve();
  window.removeEventListener("pagehide", flushPendingLayoutsOnPageHide);
  pageHideRegistered = false;
}
