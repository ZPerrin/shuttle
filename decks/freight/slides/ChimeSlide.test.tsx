import { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SlideLifecycleProvider,
  type SlideLifecycleState,
} from "../../../webapp/src/slides/slideLifecycle";
import { ChimeSlide } from "./ChimeSlide";

vi.mock("./usePackedReadout", () => ({
  usePackedReadout: () => ({
    chime: { masterBytes: 247_002, packedBytes: 24_000 },
  }),
}));

type Deferred<T> = {
  promise: Promise<T>;
  reject: (reason?: unknown) => void;
  resolve: (value: T) => void;
};

type FetchAttempt = {
  body: Deferred<ArrayBuffer>;
  response: Deferred<Response>;
  signal: AbortSignal;
};

type MediaState = {
  attempts: Deferred<void>[];
  currentTime: number;
  pauseCalls: number;
  paused: boolean;
  playCalls: number;
};

type OfflineDecode = {
  bytes: ArrayBuffer[];
  result: Deferred<AudioBuffer>;
};

type OnlineDecode = OfflineDecode & {
  closeCalls: number;
  closeResult: Deferred<void> | null;
  resumeCalls: number;
};

const originalMediaDescriptors = {
  currentTime: Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "currentTime"),
  paused: Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "paused"),
};

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, reject, resolve };
}

function lifecycleState(
  scene: "canvas" | "presentation",
  isActive: boolean,
): SlideLifecycleState {
  return {
    slideId: "freight-chime",
    scene,
    isActive,
    reason: scene === "presentation"
      ? "presentation-foreground"
      : isActive
        ? "canvas-foreground"
        : "canvas-covered",
  };
}

function ManagedChime({
  scene = "canvas",
  isActive,
}: {
  scene?: "canvas" | "presentation";
  isActive: boolean;
}) {
  return (
    <SlideLifecycleProvider state={lifecycleState(scene, isActive)}>
      <ChimeSlide />
    </SlideLifecycleProvider>
  );
}

describe("ChimeSlide lifecycle resources", () => {
  let fetchAttempts: FetchAttempt[];
  let mediaStates: WeakMap<HTMLMediaElement, MediaState>;
  let offlineDecodes: OfflineDecode[];
  let onlineDecodes: OnlineDecode[];

  const mediaStateFor = (element: HTMLMediaElement) => {
    let state = mediaStates.get(element);
    if (!state) {
      state = {
        attempts: [],
        currentTime: 0,
        pauseCalls: 0,
        paused: true,
        playCalls: 0,
      };
      mediaStates.set(element, state);
    }
    return state;
  };

  const audio = (root: ParentNode = document) =>
    root.querySelector("audio") as HTMLAudioElement;

  const createBuffer = (offset = 0) => {
    const samples = Float32Array.from(
      { length: 440 },
      (_, index) => Math.sin(index / 8 + offset) * 0.8,
    );
    return {
      duration: 2.8,
      getChannelData: vi.fn(() => samples),
      sampleRate: 44_100,
    } as unknown as AudioBuffer;
  };

  const flush = async () => {
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
  };

  const provideBytes = async (attempt: FetchAttempt) => {
    await act(async () => {
      attempt.response.resolve({
        arrayBuffer: () => attempt.body.promise,
      } as Response);
      await Promise.resolve();
      attempt.body.resolve(new ArrayBuffer(16));
      await Promise.resolve();
      await Promise.resolve();
    });
  };

  const settleDecode = async (
    decode: OfflineDecode,
    outcome: "resolve" | "reject" = "resolve",
    offset = 0,
  ) => {
    await act(async () => {
      if (outcome === "resolve") decode.result.resolve(createBuffer(offset));
      else decode.result.reject(new DOMException("EncodingError"));
      await Promise.resolve();
      await Promise.resolve();
    });
  };

  const settlePlay = async (
    attempt: Deferred<void>,
    outcome: "resolve" | "reject" = "resolve",
  ) => {
    await act(async () => {
      if (outcome === "resolve") attempt.resolve();
      else attempt.reject(new DOMException("NotAllowedError"));
      await Promise.resolve();
    });
  };

  const emitPlay = (element: HTMLAudioElement) => {
    mediaStateFor(element).paused = false;
    fireEvent.play(element);
  };

  beforeEach(() => {
    fetchAttempts = [];
    mediaStates = new WeakMap();
    offlineDecodes = [];
    onlineDecodes = [];

    vi.stubGlobal(
      "fetch",
      vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
        const response = deferred<Response>();
        const body = deferred<ArrayBuffer>();
        const signal = init?.signal;
        if (!(signal instanceof AbortSignal)) {
          throw new Error("Chime analysis fetch requires an AbortSignal");
        }
        fetchAttempts.push({ body, response, signal });
        return response.promise;
      }),
    );

    class FakeOfflineAudioContext {
      decode: OfflineDecode;

      constructor() {
        this.decode = { bytes: [], result: deferred<AudioBuffer>() };
        offlineDecodes.push(this.decode);
      }

      decodeAudioData(bytes: ArrayBuffer) {
        this.decode.bytes.push(bytes);
        return this.decode.result.promise;
      }
    }

    class FakeAudioContext {
      decode: OnlineDecode;

      constructor() {
        this.decode = {
          bytes: [],
          closeCalls: 0,
          closeResult: null,
          result: deferred<AudioBuffer>(),
          resumeCalls: 0,
        };
        onlineDecodes.push(this.decode);
      }

      close() {
        this.decode.closeCalls += 1;
        return this.decode.closeResult?.promise ?? Promise.resolve();
      }

      decodeAudioData(bytes: ArrayBuffer) {
        this.decode.bytes.push(bytes);
        return this.decode.result.promise;
      }

      resume() {
        this.decode.resumeCalls += 1;
        return Promise.resolve();
      }
    }

    vi.stubGlobal(
      "OfflineAudioContext",
      FakeOfflineAudioContext as unknown as typeof OfflineAudioContext,
    );
    vi.stubGlobal("AudioContext", FakeAudioContext as unknown as typeof AudioContext);

    Object.defineProperties(HTMLMediaElement.prototype, {
      currentTime: {
        configurable: true,
        get(this: HTMLMediaElement) {
          return mediaStateFor(this).currentTime;
        },
        set(this: HTMLMediaElement, value: number) {
          mediaStateFor(this).currentTime = value;
        },
      },
      paused: {
        configurable: true,
        get(this: HTMLMediaElement) {
          return mediaStateFor(this).paused;
        },
      },
    });

    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function play(
      this: HTMLMediaElement,
    ) {
      const state = mediaStateFor(this);
      state.playCalls += 1;
      const attempt = deferred<void>();
      state.attempts.push(attempt);
      return attempt.promise;
    });

    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function pause(
      this: HTMLMediaElement,
    ) {
      const state = mediaStateFor(this);
      state.pauseCalls += 1;
      state.paused = true;
    });
  });

  afterEach(() => {
    cleanup();
    for (const [property, descriptor] of Object.entries(originalMediaDescriptors)) {
      if (descriptor) {
        Object.defineProperty(HTMLMediaElement.prototype, property, descriptor);
      }
    }
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("starts neither analysis nor playback for an inactive owner", () => {
    const hostClick = vi.fn();
    const { container } = render(
      <div onClick={hostClick}>
        <ManagedChime isActive={false} />
      </div>,
    );
    const element = audio(container);

    expect(fetchAttempts).toHaveLength(0);
    expect(mediaStateFor(element).playCalls).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Ring the chime" }));
    expect(mediaStateFor(element).playCalls).toBe(0);
    expect(hostClick).toHaveBeenCalledTimes(1);
  });

  it("prefers OfflineAudioContext and retains only derived waveform state", async () => {
    const { container, rerender } = render(<ManagedChime isActive />);
    expect(fetchAttempts).toHaveLength(1);
    expect(fetchAttempts[0].signal.aborted).toBe(false);
    expect(mediaStateFor(audio(container)).playCalls).toBe(0);

    await provideBytes(fetchAttempts[0]);
    expect(offlineDecodes).toHaveLength(1);
    expect(onlineDecodes).toHaveLength(0);
    expect(offlineDecodes[0].bytes).toHaveLength(1);
    await settleDecode(offlineDecodes[0]);

    const path = container.querySelector(".freight-wave-band");
    expect(path).toHaveAttribute("d");
    expect(path?.getAttribute("d")).not.toBe("");
    expect(container).toHaveTextContent("440 samples · 44,100 Hz · 2.80 s");

    rerender(<ManagedChime isActive={false} />);
    rerender(<ManagedChime isActive />);
    expect(fetchAttempts).toHaveLength(1);
    expect(container.querySelector(".freight-wave-band")).toBeInTheDocument();
  });

  it("aborts an active fetch, ignores its late body, and retries on reactivation", async () => {
    const { container, rerender } = render(<ManagedChime isActive />);
    const first = fetchAttempts[0];

    rerender(<ManagedChime isActive={false} />);
    expect(first.signal.aborted).toBe(true);
    await provideBytes(first);
    expect(offlineDecodes).toHaveLength(0);
    expect(container).toHaveTextContent("decoding shipped bytes…");
    expect(container).not.toHaveTextContent("decode unavailable");

    rerender(<ManagedChime isActive />);
    expect(fetchAttempts).toHaveLength(2);
    expect(fetchAttempts[1].signal.aborted).toBe(false);
  });

  it("ignores an uncancellable OfflineAudioContext tail and retries when active again", async () => {
    const { container, rerender } = render(<ManagedChime isActive />);
    await provideBytes(fetchAttempts[0]);
    const staleDecode = offlineDecodes[0];

    rerender(<ManagedChime isActive={false} />);
    expect(fetchAttempts[0].signal.aborted).toBe(true);
    await settleDecode(staleDecode);
    expect(container.querySelector(".freight-wave-band")).not.toBeInTheDocument();
    expect(container).not.toHaveTextContent("decode unavailable");

    rerender(<ManagedChime isActive />);
    expect(fetchAttempts).toHaveLength(2);
    await provideBytes(fetchAttempts[1]);
    expect(offlineDecodes).toHaveLength(2);
    await settleDecode(offlineDecodes[1], "resolve", 1);
    expect(container.querySelector(".freight-wave-band")).toBeInTheDocument();
  });

  it.each(["success", "failure", "deactivation", "unmount"] as const)(
    "closes an AudioContext fallback exactly once after %s",
    async (terminal) => {
      vi.stubGlobal("OfflineAudioContext", undefined);
      const view = render(<ManagedChime isActive />);
      await provideBytes(fetchAttempts[0]);
      const context = onlineDecodes[0];
      expect(context.resumeCalls).toBe(0);

      if (terminal === "success") {
        await settleDecode(context);
        expect(view.container.querySelector(".freight-wave-band")).toBeInTheDocument();
      } else if (terminal === "failure") {
        await settleDecode(context, "reject");
        expect(view.container).toHaveTextContent("decode unavailable");
      } else if (terminal === "deactivation") {
        view.rerender(<ManagedChime isActive={false} />);
        expect(context.closeCalls).toBe(1);
        await settleDecode(context);
        expect(view.container.querySelector(".freight-wave-band")).not.toBeInTheDocument();
      } else {
        view.unmount();
        expect(context.closeCalls).toBe(1);
        await settleDecode(context);
      }

      expect(context.closeCalls).toBe(1);
      expect(context.resumeCalls).toBe(0);
    },
  );

  it("handles an AudioContext close rejection without leaking a rejection", async () => {
    vi.stubGlobal("OfflineAudioContext", undefined);
    render(<ManagedChime isActive />);
    await provideBytes(fetchAttempts[0]);
    const context = onlineDecodes[0];
    context.closeResult = deferred<void>();
    await settleDecode(context);
    await act(async () => {
      context.closeResult?.reject(new DOMException("InvalidStateError"));
      await Promise.resolve();
    });
    expect(context.closeCalls).toBe(1);
  });

  it.each(["fetch", "web-audio"] as const)(
    "treats missing %s capability as terminal without disabling Ring",
    async (capability) => {
      if (capability === "fetch") {
        vi.stubGlobal("fetch", undefined);
      } else {
        vi.stubGlobal("OfflineAudioContext", undefined);
        vi.stubGlobal("AudioContext", undefined);
      }
      const { container } = render(<ManagedChime isActive />);
      await flush();

      expect(fetchAttempts).toHaveLength(0);
      expect(container).toHaveTextContent("decode unavailable in this environment");
      expect(screen.getByRole("button", { name: "Ring the chime" })).toBeEnabled();
    },
  );

  it("restarts from zero synchronously and mounts the playhead only after native play", () => {
    const { container } = render(<ManagedChime isActive />);
    const element = audio(container);
    const state = mediaStateFor(element);
    element.currentTime = 1.7;

    fireEvent.click(screen.getByRole("button", { name: "Ring the chime" }));
    expect(element.currentTime).toBe(0);
    expect(state.playCalls).toBe(1);
    expect(container.querySelector(".freight-playhead")).not.toBeInTheDocument();

    emitPlay(element);
    const firstPlayhead = container.querySelector(".freight-playhead");
    expect(firstPlayhead).toBeInTheDocument();
    element.currentTime = 1.1;
    fireEvent.click(screen.getByRole("button", { name: "Ring again" }));
    expect(element.currentTime).toBe(0);
    expect(state.playCalls).toBe(2);
    expect(container.querySelector(".freight-playhead")).not.toBe(firstPlayhead);
    fireEvent.ended(element);
    expect(container.querySelector(".freight-playhead")).not.toBeInTheDocument();
  });

  it("pauses and resets on cover, ignores late playback, and never resumes automatically", async () => {
    const { container, rerender, unmount } = render(<ManagedChime isActive />);
    const element = audio(container);
    const state = mediaStateFor(element);
    fireEvent.click(screen.getByRole("button", { name: "Ring the chime" }));
    const pending = state.attempts[0];
    emitPlay(element);
    element.currentTime = 1.25;

    rerender(<ManagedChime isActive={false} />);
    expect(state.paused).toBe(true);
    expect(element.currentTime).toBe(0);
    expect(container.querySelector(".freight-playhead")).not.toBeInTheDocument();
    const pausesAfterCover = state.pauseCalls;
    await settlePlay(pending);
    expect(state.pauseCalls).toBeGreaterThan(pausesAfterCover);
    emitPlay(element);
    expect(state.paused).toBe(true);
    expect(element.currentTime).toBe(0);

    rerender(<ManagedChime isActive />);
    expect(state.playCalls).toBe(1);
    expect(state.paused).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Ring the chime" }));
    expect(state.playCalls).toBe(2);

    unmount();
    expect(state.paused).toBe(true);
    expect(element.currentTime).toBe(0);
  });

  it("keeps a rejected play retryable and makes a native media error playback-only", async () => {
    const { container } = render(<ManagedChime isActive />);
    const element = audio(container);
    const state = mediaStateFor(element);
    fireEvent.click(screen.getByRole("button", { name: "Ring the chime" }));
    await settlePlay(state.attempts[0], "reject");
    expect(container.querySelector(".freight-playhead")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ring the chime" })).toBeEnabled();

    await provideBytes(fetchAttempts[0]);
    await settleDecode(offlineDecodes[0]);
    fireEvent.error(element);
    expect(screen.getByRole("button", { name: "Audio unavailable" })).toBeDisabled();
    expect(container.querySelector(".freight-wave-band")).toBeInTheDocument();
    expect(container).toHaveTextContent("Embedded audio");
  });

  it("keeps canvas and presentation analysis, sweep, failure, and output independent", async () => {
    function OwnedScenes({ presenting }: { presenting: boolean }) {
      return (
        <>
          <div data-testid="canvas-copy">
            <ManagedChime scene="canvas" isActive={!presenting} />
          </div>
          {presenting ? (
            <div data-testid="presentation-copy">
              <ManagedChime scene="presentation" isActive />
            </div>
          ) : null}
        </>
      );
    }

    const { rerender } = render(<OwnedScenes presenting={false} />);
    const canvasRoot = screen.getByTestId("canvas-copy");
    const canvasAudio = audio(canvasRoot);
    const canvasMedia = mediaStateFor(canvasAudio);
    await provideBytes(fetchAttempts[0]);
    await settleDecode(offlineDecodes[0]);
    fireEvent.click(within(canvasRoot).getByRole("button", { name: "Ring the chime" }));
    emitPlay(canvasAudio);
    canvasAudio.currentTime = 1.4;

    rerender(<OwnedScenes presenting />);
    const presentationRoot = screen.getByTestId("presentation-copy");
    const presentationAudio = audio(presentationRoot);
    const presentationMedia = mediaStateFor(presentationAudio);
    expect(canvasMedia.paused).toBe(true);
    expect(canvasAudio.currentTime).toBe(0);
    expect(canvasRoot.querySelector(".freight-wave-band")).toBeInTheDocument();
    expect(fetchAttempts).toHaveLength(2);
    expect(presentationRoot.querySelector(".freight-wave-band")).not.toBeInTheDocument();
    expect(presentationMedia.playCalls).toBe(0);

    fireEvent.click(
      within(presentationRoot).getByRole("button", { name: "Ring the chime" }),
    );
    emitPlay(presentationAudio);
    expect(canvasMedia.paused).toBe(true);
    expect(presentationMedia.paused).toBe(false);
    fireEvent.error(presentationAudio);
    expect(within(presentationRoot).getByRole("button", { name: "Audio unavailable" }))
      .toBeDisabled();
    expect(within(canvasRoot).getByRole("button", { name: "Ring the chime" })).toBeEnabled();

    rerender(<OwnedScenes presenting={false} />);
    expect(canvasRoot.querySelector(".freight-wave-band")).toBeInTheDocument();
    expect(canvasMedia.playCalls).toBe(1);
    expect(canvasMedia.paused).toBe(true);
  });

  it("is StrictMode-safe across trial analysis and final unmount", async () => {
    const { container, unmount } = render(
      <StrictMode>
        <ManagedChime isActive />
      </StrictMode>,
    );
    expect(fetchAttempts).toHaveLength(2);
    expect(fetchAttempts[0].signal.aborted).toBe(true);
    expect(fetchAttempts[1].signal.aborted).toBe(false);

    await provideBytes(fetchAttempts[0]);
    expect(offlineDecodes).toHaveLength(0);
    await provideBytes(fetchAttempts[1]);
    await settleDecode(offlineDecodes[0]);
    expect(container.querySelectorAll(".freight-wave-band")).toHaveLength(1);

    const element = audio(container);
    const state = mediaStateFor(element);
    unmount();
    expect(state.paused).toBe(true);
    expect(element.currentTime).toBe(0);
  });

  it("keeps an unmanaged direct render active-compatible", () => {
    render(<ChimeSlide />);
    expect(fetchAttempts).toHaveLength(1);
    expect(fetchAttempts[0].signal.aborted).toBe(false);
  });
});
