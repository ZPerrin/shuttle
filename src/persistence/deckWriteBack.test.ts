import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DECK_LAYOUT_ENDPOINT,
  DECK_WRITE_DEBOUNCE_MS,
  getWriteBackStatus,
  initWriteBack,
  isWriteBackConnected,
  persistDeckLayout,
  resetWriteBackForTests,
  subscribeWriteBackStatus,
} from "./deckWriteBack";

function createFetchMock() {
  const posts: Array<{ deckId: string; layout: unknown }> = [];
  let probeOk = true;
  let failNextPost = false;
  const missingDecks = new Set<string>();
  let gate: Promise<void> | null = null;

  const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    if (!init || init.method !== "POST") {
      return {
        ok: probeOk,
        status: probeOk ? 200 : 404,
        json: async () => ({ enabled: true }),
      } as unknown as Response;
    }

    if (gate) {
      const parked = gate;

      gate = null;
      await parked;
    }

    if (failNextPost) {
      failNextPost = false;
      throw new TypeError("network down");
    }

    const body = JSON.parse(String(init.body)) as { deckId: string; layout: unknown };

    if (missingDecks.has(body.deckId)) {
      return { ok: false, status: 404 } as Response;
    }

    posts.push(body);
    return { ok: true, status: 204 } as Response;
  });

  return {
    fetchMock,
    posts,
    disableProbe: () => {
      probeOk = false;
    },
    failNextPost: () => {
      failNextPost = true;
    },
    markDeckMissing: (deckId: string) => missingDecks.add(deckId),
    holdNextPost: () => {
      let release!: () => void;

      gate = new Promise((resolve) => {
        release = resolve;
      });

      return release;
    },
  };
}

describe("deckWriteBack", () => {
  beforeEach(() => {
    resetWriteBackForTests();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("starts disconnected and ignores persist calls before init", async () => {
    const { fetchMock } = createFetchMock();
    vi.stubGlobal("fetch", fetchMock);

    persistDeckLayout("demo", { version: 1, slideRoute: ["a"] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(fetchMock).not.toHaveBeenCalledWith(
      DECK_LAYOUT_ENDPOINT,
      expect.objectContaining({ method: "POST" }),
    );
    expect(getWriteBackStatus()).toBe("off");
    expect(isWriteBackConnected()).toBe(false);
  });

  it("connects when the probe succeeds", async () => {
    const { fetchMock } = createFetchMock();
    vi.stubGlobal("fetch", fetchMock);

    await expect(initWriteBack()).resolves.toBe(true);
    expect(isWriteBackConnected()).toBe(true);
    expect(getWriteBackStatus()).toBe("on");
  });

  it("stays disconnected when the probe returns non-ok", async () => {
    const { fetchMock, disableProbe } = createFetchMock();
    disableProbe();
    vi.stubGlobal("fetch", fetchMock);

    await expect(initWriteBack()).resolves.toBe(false);
    expect(isWriteBackConnected()).toBe(false);
    expect(getWriteBackStatus()).toBe("off");
  });

  it("stays disconnected when a static host answers the probe with fallback HTML", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError("not JSON");
      },
    }) as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);

    await expect(initWriteBack()).resolves.toBe(false);
    expect(isWriteBackConnected()).toBe(false);
    expect(getWriteBackStatus()).toBe("off");
  });

  it("stays disconnected when the probe fetch throws", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("no dev server");
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(initWriteBack()).resolves.toBe(false);
    expect(isWriteBackConnected()).toBe(false);
    expect(getWriteBackStatus()).toBe("off");
  });

  it("debounces a burst into one POST carrying the latest layout", async () => {
    const { fetchMock, posts } = createFetchMock();
    vi.stubGlobal("fetch", fetchMock);
    await initWriteBack();

    persistDeckLayout("demo", { version: 1, slideRoute: ["a", "b"] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS / 2);
    persistDeckLayout("demo", { version: 1, slideRoute: ["b", "a"] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(posts).toHaveLength(1);
    expect(posts[0]).toEqual({ deckId: "demo", layout: { version: 1, slideRoute: ["b", "a"] } });
  });

  it("marks a network failure as an error and retries on the next commit", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { fetchMock, posts, failNextPost } = createFetchMock();
    vi.stubGlobal("fetch", fetchMock);
    await initWriteBack();

    failNextPost();
    persistDeckLayout("demo", { version: 1, slideRoute: ["a"] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(getWriteBackStatus()).toBe("error");
    expect(posts).toHaveLength(0);
    expect(warn).toHaveBeenCalled();

    persistDeckLayout("demo", { version: 1, slideRoute: ["a"] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(posts).toHaveLength(1);
    expect(getWriteBackStatus()).toBe("on");
  });

  it("warns and drops a 404 deck without affecting later writes", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { fetchMock, posts, markDeckMissing } = createFetchMock();
    markDeckMissing("ghost");
    vi.stubGlobal("fetch", fetchMock);
    await initWriteBack();

    persistDeckLayout("ghost", { version: 1, slideRoute: [] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(posts).toHaveLength(0);
    expect(getWriteBackStatus()).toBe("on");
    expect(warn).toHaveBeenCalled();

    persistDeckLayout("demo", { version: 1, slideRoute: ["a"] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(posts).toHaveLength(1);
    expect(posts[0]).toEqual({ deckId: "demo", layout: { version: 1, slideRoute: ["a"] } });
  });

  it("keeps a layout queued during an in-flight write and flushes it after", async () => {
    const { fetchMock, posts, holdNextPost } = createFetchMock();
    vi.stubGlobal("fetch", fetchMock);
    await initWriteBack();

    persistDeckLayout("demo", { version: 1, slideRoute: ["a", "b"] });
    const release = holdNextPost();
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS);
    // The first POST is parked mid-flight; a newer commit lands now.
    persistDeckLayout("demo", { version: 1, slideRoute: ["b", "a"] });
    release();
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(posts).toHaveLength(2);
    expect(posts[1]).toEqual({ deckId: "demo", layout: { version: 1, slideRoute: ["b", "a"] } });
  });

  it("notifies status subscribers on transitions", async () => {
    const seen: string[] = [];
    const unsubscribe = subscribeWriteBackStatus(() => seen.push(getWriteBackStatus()));
    const { fetchMock, failNextPost } = createFetchMock();
    vi.stubGlobal("fetch", fetchMock);

    await initWriteBack();
    failNextPost();
    persistDeckLayout("demo", { version: 1, slideRoute: [] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(seen).toEqual(["on", "error"]);
    unsubscribe();
  });
});

describe("pagehide flush", () => {
  beforeEach(() => {
    resetWriteBackForTests();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("flushes a pending layout with keepalive on pagehide and cancels the debounce timer", async () => {
    const { fetchMock, posts } = createFetchMock();
    vi.stubGlobal("fetch", fetchMock);
    await initWriteBack();

    persistDeckLayout("demo", { version: 1, slideRoute: ["a", "b"] });
    // Still inside the debounce window: no timer has fired yet.

    window.dispatchEvent(new Event("pagehide"));
    // Flushing is synchronous handoff to fetch(); let any microtasks settle.
    await vi.advanceTimersByTimeAsync(0);

    const postCalls = fetchMock.mock.calls.filter(
      ([, init]) => (init as RequestInit | undefined)?.method === "POST",
    );
    expect(postCalls).toHaveLength(1);
    const [url, init] = postCalls[0] as [string, RequestInit];
    expect(url).toBe(DECK_LAYOUT_ENDPOINT);
    expect(init.keepalive).toBe(true);
    expect(JSON.parse(String(init.body))).toEqual({
      deckId: "demo",
      layout: { version: 1, slideRoute: ["a", "b"] },
    });

    // The debounce timer was cancelled, so letting it "fire" must not POST again.
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);
    const postCallsAfter = fetchMock.mock.calls.filter(
      ([, init]) => (init as RequestInit | undefined)?.method === "POST",
    );
    expect(postCallsAfter).toHaveLength(1);
    expect(posts).toHaveLength(1);
  });

  it("sends nothing on pagehide when the write-back endpoint never connected", async () => {
    const { fetchMock, disableProbe } = createFetchMock();
    disableProbe();
    vi.stubGlobal("fetch", fetchMock);

    await initWriteBack();
    expect(isWriteBackConnected()).toBe(false);

    window.dispatchEvent(new Event("pagehide"));
    await vi.advanceTimersByTimeAsync(0);

    const postCalls = fetchMock.mock.calls.filter(
      ([, init]) => (init as RequestInit | undefined)?.method === "POST",
    );
    expect(postCalls).toHaveLength(0);
  });
});
