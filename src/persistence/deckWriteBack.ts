import type { DeckLayoutSidecar } from "../workbench/deckLayout";

export type WriteBackStatus = "off" | "on" | "error";

export const DECK_WRITE_DEBOUNCE_MS = 500;

let directoryHandle: FileSystemDirectoryHandle | null = null;
let status: WriteBackStatus = "off";
const statusListeners = new Set<() => void>();
const pendingLayouts = new Map<string, DeckLayoutSidecar>();
const writeTimers = new Map<string, number>();
// Writes chain onto one promise so debounced flushes never interleave.
let writeChain: Promise<void> = Promise.resolve();

function setStatus(next: WriteBackStatus): void {
  if (status === next) {
    return;
  }

  status = next;
  for (const listener of statusListeners) {
    listener();
  }
}

export function isWriteBackSupported(): boolean {
  return typeof window !== "undefined" && typeof window.showDirectoryPicker === "function";
}

export function isWriteBackConnected(): boolean {
  return directoryHandle !== null;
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

async function containsDeckFolder(
  handle: FileSystemDirectoryHandle,
  deckIds: string[],
): Promise<boolean> {
  for (const deckId of deckIds) {
    try {
      const deckDirectory = await handle.getDirectoryHandle(deckId);

      await deckDirectory.getFileHandle("deck.meta.json");
      return true;
    } catch {
      // Keep probing; any one registered deck folder validates the pick.
    }
  }

  return false;
}

/**
 * Ask the user for the decks folder. Resolves true when a directory holding
 * at least one registered deck folder was connected; the handle lives in
 * memory for the session only.
 */
export async function connectDecksFolder(deckIds: string[]): Promise<boolean> {
  if (!isWriteBackSupported()) {
    return false;
  }

  let handle: FileSystemDirectoryHandle;

  try {
    handle = await window.showDirectoryPicker!({ mode: "readwrite" });
  } catch {
    return false;
  }

  if (!(await containsDeckFolder(handle, deckIds))) {
    console.warn(
      "[shuttle] the picked folder holds none of the registered decks; connection rejected",
    );
    return false;
  }

  directoryHandle = handle;
  setStatus("on");
  return true;
}

/**
 * Queue a debounced write of decks/<id>/deck.layout.json. A no-op until a
 * folder is connected. A failed write keeps its layout pending; any later
 * flush retries it.
 */
export function persistDeckLayout(deckId: string, layout: DeckLayoutSidecar): void {
  if (!directoryHandle) {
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
    if (!directoryHandle) {
      return;
    }

    for (const [deckId, layout] of [...pendingLayouts]) {
      if (writeTimers.has(deckId)) {
        // Still debouncing its own burst; its timer will flush it.
        continue;
      }

      let deckDirectory: FileSystemDirectoryHandle;

      try {
        deckDirectory = await directoryHandle.getDirectoryHandle(deckId);
      } catch {
        // The app never scaffolds deck folders.
        console.warn(
          `[shuttle] no "${deckId}" folder in the connected decks directory; skipping write-back`,
        );
        if (pendingLayouts.get(deckId) === layout) {
          pendingLayouts.delete(deckId);
        }
        continue;
      }

      try {
        const file = await deckDirectory.getFileHandle("deck.layout.json", { create: true });
        const writable = await file.createWritable();

        await writable.write(`${JSON.stringify(layout, null, 2)}\n`);
        await writable.close();
        // A commit may have queued a newer layout while this write was in
        // flight; only clear the entry if it is still the one just written —
        // the newer layout's own timer flushes it.
        if (pendingLayouts.get(deckId) === layout) {
          pendingLayouts.delete(deckId);
        }
        setStatus("on");
      } catch (error) {
        console.warn(`[shuttle] failed to write deck.layout.json for "${deckId}"`, error);
        setStatus("error");
      }
    }
  });
}

/** Test-only: drop the connection, pending writes, timers, and listeners. */
export function resetWriteBackForTests(): void {
  directoryHandle = null;
  status = "off";
  statusListeners.clear();
  pendingLayouts.clear();
  for (const timer of writeTimers.values()) {
    window.clearTimeout(timer);
  }
  writeTimers.clear();
  writeChain = Promise.resolve();
}
