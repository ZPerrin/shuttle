import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  connectDecksFolder,
  DECK_WRITE_DEBOUNCE_MS,
  getWriteBackStatus,
  isWriteBackConnected,
  isWriteBackSupported,
  persistDeckLayout,
  resetWriteBackForTests,
  subscribeWriteBackStatus,
} from "./deckWriteBack";

type FakeDirectory = ReturnType<typeof createFakeDecksDirectory>;

function createFakeDecksDirectory(initial: Record<string, Record<string, string>>) {
  const files: Record<string, Record<string, string>> = structuredClone(initial);
  const writes: Array<{ path: string; content: string }> = [];
  let failNextWrite = false;
  let writeGate: Promise<void> | null = null;

  const handle = {
    getDirectoryHandle: async (name: string) => {
      if (!files[name]) {
        throw new DOMException(`${name} not found`, "NotFoundError");
      }

      return {
        getFileHandle: async (fileName: string, options?: { create?: boolean }) => {
          if (files[name][fileName] === undefined && !options?.create) {
            throw new DOMException(`${fileName} not found`, "NotFoundError");
          }

          return {
            createWritable: async () => {
              if (failNextWrite) {
                failNextWrite = false;
                throw new DOMException("permission revoked", "NotAllowedError");
              }

              let buffer = "";

              return {
                write: async (data: string) => {
                  buffer += data;
                },
                close: async () => {
                  if (writeGate) {
                    const gate = writeGate;

                    writeGate = null;
                    await gate;
                  }

                  files[name][fileName] = buffer;
                  writes.push({ path: `${name}/${fileName}`, content: buffer });
                },
              };
            },
          };
        },
      };
    },
  } as unknown as FileSystemDirectoryHandle;

  return {
    handle,
    files,
    writes,
    failNextWrite: () => {
      failNextWrite = true;
    },
    holdNextWrite: () => {
      let release!: () => void;

      writeGate = new Promise((resolve) => {
        release = resolve;
      });

      return release;
    },
  };
}

async function connect(directory: FakeDirectory, deckIds = ["demo"]) {
  window.showDirectoryPicker = vi.fn(async () => directory.handle);

  return connectDecksFolder(deckIds);
}

describe("deckWriteBack", () => {
  beforeEach(() => {
    resetWriteBackForTests();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    delete window.showDirectoryPicker;
    vi.restoreAllMocks();
  });

  it("is unsupported without a directory picker and connect resolves false", async () => {
    expect(isWriteBackSupported()).toBe(false);
    await expect(connectDecksFolder(["demo"])).resolves.toBe(false);
    expect(isWriteBackConnected()).toBe(false);
  });

  it("connects a directory that contains a registered deck folder", async () => {
    const directory = createFakeDecksDirectory({ demo: { "deck.meta.json": "{}" } });

    await expect(connect(directory)).resolves.toBe(true);
    expect(isWriteBackConnected()).toBe(true);
    expect(getWriteBackStatus()).toBe("on");
  });

  it("rejects a directory that holds none of the registered decks", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const directory = createFakeDecksDirectory({ unrelated: {} });

    await expect(connect(directory)).resolves.toBe(false);
    expect(isWriteBackConnected()).toBe(false);
    expect(getWriteBackStatus()).toBe("off");
    expect(warn).toHaveBeenCalled();
  });

  it("treats a dismissed picker as no connection", async () => {
    window.showDirectoryPicker = vi.fn(async () => {
      throw new DOMException("dismissed", "AbortError");
    });

    await expect(connectDecksFolder(["demo"])).resolves.toBe(false);
  });

  it("ignores persist calls until a folder is connected", async () => {
    persistDeckLayout("demo", { version: 1, route: ["a"] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(getWriteBackStatus()).toBe("off");
  });

  it("debounces a burst into one pretty-printed write of the latest layout", async () => {
    const directory = createFakeDecksDirectory({ demo: { "deck.meta.json": "{}" } });
    await connect(directory);

    persistDeckLayout("demo", { version: 1, route: ["a", "b"] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS / 2);
    persistDeckLayout("demo", { version: 1, route: ["b", "a"] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(directory.writes).toHaveLength(1);
    expect(directory.writes[0].path).toBe("demo/deck.layout.json");
    expect(directory.writes[0].content).toBe(
      `${JSON.stringify({ version: 1, route: ["b", "a"] }, null, 2)}\n`,
    );
  });

  it("marks a failed write as an error and retries it on the next commit", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const directory = createFakeDecksDirectory({ demo: { "deck.meta.json": "{}" } });
    await connect(directory);

    directory.failNextWrite();
    persistDeckLayout("demo", { version: 1, route: ["a"] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(getWriteBackStatus()).toBe("error");
    expect(directory.writes).toHaveLength(0);
    expect(warn).toHaveBeenCalled();

    persistDeckLayout("demo", { version: 1, route: ["a"] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(directory.writes).toHaveLength(1);
    expect(getWriteBackStatus()).toBe("on");
  });

  it("keeps a layout queued during an in-flight write and flushes it after", async () => {
    const directory = createFakeDecksDirectory({ demo: { "deck.meta.json": "{}" } });
    await connect(directory);

    persistDeckLayout("demo", { version: 1, route: ["a", "b"] });
    const release = directory.holdNextWrite();
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS);
    // The first write is parked inside close(); a newer commit lands now.
    persistDeckLayout("demo", { version: 1, route: ["b", "a"] });
    release();
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(directory.writes).toHaveLength(2);
    expect(directory.writes[1].content).toBe(
      `${JSON.stringify({ version: 1, route: ["b", "a"] }, null, 2)}\n`,
    );
  });

  it("warns and skips decks whose folder is missing without scaffolding it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const directory = createFakeDecksDirectory({ demo: { "deck.meta.json": "{}" } });
    await connect(directory);

    persistDeckLayout("ghost", { version: 1, route: [] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(directory.writes).toHaveLength(0);
    expect(directory.files.ghost).toBeUndefined();
    expect(getWriteBackStatus()).toBe("on");
    expect(warn).toHaveBeenCalled();
  });

  it("notifies status subscribers on transitions", async () => {
    const seen: string[] = [];
    const unsubscribe = subscribeWriteBackStatus(() => seen.push(getWriteBackStatus()));
    const directory = createFakeDecksDirectory({ demo: { "deck.meta.json": "{}" } });

    await connect(directory);
    directory.failNextWrite();
    persistDeckLayout("demo", { version: 1, route: [] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(seen).toEqual(["on", "error"]);
    unsubscribe();
  });
});
