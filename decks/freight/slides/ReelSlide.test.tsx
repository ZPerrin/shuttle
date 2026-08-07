import { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SlideLifecycleProvider,
  type SlideLifecycleState,
} from "../../../webapp/src/slides/slideLifecycle";
import { ReelSlide } from "./ReelSlide";

vi.mock("./usePackedReadout", () => ({
  usePackedReadout: () => ({
    reel: { masterBytes: 2_000_000, packedBytes: 800_000 },
  }),
}));

type DeferredPlay = {
  promise: Promise<void>;
  reject: (reason?: unknown) => void;
  resolve: () => void;
};

type MediaState = {
  attempts: DeferredPlay[];
  currentTime: number;
  muted: boolean;
  pauseCalls: number;
  paused: boolean;
  playCalls: number;
};

const originalMediaDescriptors = {
  currentTime: Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "currentTime"),
  muted: Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "muted"),
  paused: Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "paused"),
};

function lifecycleState(
  scene: "canvas" | "presentation",
  isActive: boolean,
): SlideLifecycleState {
  return {
    slideId: "freight-reel",
    scene,
    isActive,
    reason: scene === "presentation"
      ? "presentation-foreground"
      : isActive
        ? "canvas-foreground"
        : "canvas-covered",
  };
}

function ManagedReel({
  scene = "canvas",
  isActive,
}: {
  scene?: "canvas" | "presentation";
  isActive: boolean;
}) {
  return (
    <SlideLifecycleProvider state={lifecycleState(scene, isActive)}>
      <ReelSlide />
    </SlideLifecycleProvider>
  );
}

describe("ReelSlide lifecycle playback", () => {
  let reducedMotion: boolean;
  let states: WeakMap<HTMLMediaElement, MediaState>;

  const stateFor = (element: HTMLMediaElement) => {
    let state = states.get(element);
    if (!state) {
      state = {
        attempts: [],
        currentTime: 0,
        muted: false,
        pauseCalls: 0,
        paused: true,
        playCalls: 0,
      };
      states.set(element, state);
    }
    return state;
  };

  const video = (root: ParentNode = document) =>
    root.querySelector("video") as HTMLVideoElement;

  const emitPlay = (element: HTMLVideoElement) => {
    stateFor(element).paused = false;
    fireEvent.play(element);
  };

  const settle = async (
    attempt: DeferredPlay,
    outcome: "resolve" | "reject" = "resolve",
  ) => {
    await act(async () => {
      if (outcome === "resolve") attempt.resolve();
      else attempt.reject(new DOMException("NotAllowedError"));
      await Promise.resolve();
    });
  };

  beforeEach(() => {
    reducedMotion = false;
    states = new WeakMap();

    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        addEventListener: vi.fn(),
        addListener: vi.fn(),
        dispatchEvent: vi.fn(),
        matches: reducedMotion,
        media: "(prefers-reduced-motion: reduce)",
        onchange: null,
        removeEventListener: vi.fn(),
        removeListener: vi.fn(),
      })),
    );

    Object.defineProperties(HTMLMediaElement.prototype, {
      currentTime: {
        configurable: true,
        get(this: HTMLMediaElement) {
          return stateFor(this).currentTime;
        },
        set(this: HTMLMediaElement, value: number) {
          stateFor(this).currentTime = value;
        },
      },
      muted: {
        configurable: true,
        get(this: HTMLMediaElement) {
          return stateFor(this).muted;
        },
        set(this: HTMLMediaElement, value: boolean) {
          stateFor(this).muted = value;
        },
      },
      paused: {
        configurable: true,
        get(this: HTMLMediaElement) {
          return stateFor(this).paused;
        },
      },
    });

    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function play(
      this: HTMLMediaElement,
    ) {
      const state = stateFor(this);
      state.playCalls += 1;
      let resolve!: () => void;
      let reject!: (reason?: unknown) => void;
      const promise = new Promise<void>((resolvePromise, rejectPromise) => {
        resolve = resolvePromise;
        reject = rejectPromise;
      });
      state.attempts.push({ promise, reject, resolve });
      return promise;
    });

    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function pause(
      this: HTMLMediaElement,
    ) {
      const state = stateFor(this);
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

  it("attempts controlled muted autoplay and waits for the native play event", () => {
    const { container } = render(<ManagedReel isActive />);
    const element = video(container);
    const state = stateFor(element);

    expect(element.autoplay).toBe(false);
    expect(element.muted).toBe(true);
    expect(element.loop).toBe(true);
    expect(element.playsInline).toBe(true);
    expect(element.preload).toBe("auto");
    expect(state.playCalls).toBe(1);
    expect(screen.getByRole("button", { name: "Roll reel" })).toBeInTheDocument();

    emitPlay(element);
    expect(screen.getByRole("button", { name: "Pause reel" })).toBeInTheDocument();
  });

  it("does not autoplay an inactive or reduced-motion copy, but permits an active gesture", () => {
    const { container, unmount } = render(<ManagedReel isActive={false} />);
    const inactiveVideo = video(container);
    expect(stateFor(inactiveVideo).playCalls).toBe(0);
    unmount();

    reducedMotion = true;
    const reduced = render(<ManagedReel isActive />);
    const reducedVideo = video(reduced.container);
    expect(stateFor(reducedVideo).playCalls).toBe(0);

    fireEvent.click(screen.getByRole("button", { name: "Roll reel" }));
    expect(reducedVideo.muted).toBe(false);
    expect(stateFor(reducedVideo).playCalls).toBe(1);
  });

  it("settles autoplay rejection to a truthful, retryable paused control", async () => {
    const { container } = render(<ManagedReel isActive />);
    const element = video(container);
    const state = stateFor(element);

    await settle(state.attempts[0], "reject");
    expect(state.paused).toBe(true);
    expect(screen.getByRole("button", { name: "Roll reel" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Roll reel" }));
    expect(element.muted).toBe(false);
    expect(state.playCalls).toBe(2);
  });

  it("keeps the control fenced only while active and preserves a user pause", () => {
    const hostClick = vi.fn();
    const { container, rerender } = render(
      <div onClick={hostClick}>
        <ManagedReel isActive />
      </div>,
    );
    const element = video(container);
    const state = stateFor(element);
    emitPlay(element);
    element.currentTime = 7.25;

    fireEvent.click(screen.getByRole("button", { name: "Pause reel" }));
    expect(hostClick).not.toHaveBeenCalled();
    expect(state.paused).toBe(true);
    expect(screen.getByRole("button", { name: "Roll reel" })).toBeInTheDocument();

    rerender(
      <div onClick={hostClick}>
        <ManagedReel isActive={false} />
      </div>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Roll reel" }));
    expect(hostClick).toHaveBeenCalledTimes(1);
    expect(state.playCalls).toBe(1);

    rerender(
      <div onClick={hostClick}>
        <ManagedReel isActive />
      </div>,
    );
    expect(element.currentTime).toBe(7.25);
    expect(state.playCalls).toBe(1);
    expect(state.paused).toBe(true);
  });

  it("resumes retained muted autoplay but requires a fresh gesture after audible cover", async () => {
    const { container, rerender } = render(<ManagedReel isActive />);
    const element = video(container);
    const state = stateFor(element);

    await settle(state.attempts[0]);
    emitPlay(element);
    element.currentTime = 4.5;
    rerender(<ManagedReel isActive={false} />);
    expect(state.paused).toBe(true);
    expect(element.currentTime).toBe(4.5);

    rerender(<ManagedReel isActive />);
    expect(state.playCalls).toBe(2);
    expect(element.muted).toBe(true);
    expect(element.currentTime).toBe(4.5);

    await settle(state.attempts[1], "reject");
    fireEvent.click(screen.getByRole("button", { name: "Roll reel" }));
    expect(state.playCalls).toBe(3);
    expect(element.muted).toBe(false);
    emitPlay(element);
    element.currentTime = 9.75;

    rerender(<ManagedReel isActive={false} />);
    rerender(<ManagedReel isActive />);
    expect(state.playCalls).toBe(3);
    expect(state.paused).toBe(true);
    expect(element.currentTime).toBe(9.75);

    fireEvent.click(screen.getByRole("button", { name: "Roll reel" }));
    expect(state.playCalls).toBe(4);
    expect(element.currentTime).toBe(9.75);
  });

  it("keeps canvas and presentation elements, timelines, mute, and intent independent", async () => {
    function OwnedScenes({ presenting }: { presenting: boolean }) {
      return (
        <>
          <div data-testid="canvas-copy">
            <ManagedReel scene="canvas" isActive={!presenting} />
          </div>
          {presenting ? (
            <div data-testid="presentation-copy">
              <ManagedReel scene="presentation" isActive />
            </div>
          ) : null}
        </>
      );
    }

    const { rerender } = render(<OwnedScenes presenting={false} />);
    const canvasVideo = video(screen.getByTestId("canvas-copy"));
    const canvasState = stateFor(canvasVideo);
    await settle(canvasState.attempts[0], "reject");
    fireEvent.click(within(screen.getByTestId("canvas-copy")).getByRole("button"));
    emitPlay(canvasVideo);
    canvasVideo.currentTime = 11.25;

    rerender(<OwnedScenes presenting />);
    const presentationVideo = video(screen.getByTestId("presentation-copy"));
    const presentationState = stateFor(presentationVideo);
    expect(presentationVideo).not.toBe(canvasVideo);
    expect(canvasState.paused).toBe(true);
    expect(canvasVideo.currentTime).toBe(11.25);
    expect(canvasVideo.muted).toBe(false);
    expect(presentationVideo.currentTime).toBe(0);
    expect(presentationVideo.muted).toBe(true);
    expect(presentationState.playCalls).toBe(1);

    emitPlay(presentationVideo);
    expect(canvasState.paused).toBe(true);
    expect(presentationState.paused).toBe(false);

    rerender(<OwnedScenes presenting={false} />);
    expect(canvasState.paused).toBe(true);
    expect(canvasState.playCalls).toBe(2);
    expect(canvasVideo.currentTime).toBe(11.25);
  });

  it("invalidates late play promises and native play events after deactivation", async () => {
    const { container, rerender } = render(<ManagedReel isActive />);
    const element = video(container);
    const state = stateFor(element);
    const pending = state.attempts[0];

    rerender(<ManagedReel isActive={false} />);
    const pausesAfterCover = state.pauseCalls;
    await settle(pending);
    expect(state.pauseCalls).toBeGreaterThan(pausesAfterCover);
    expect(state.paused).toBe(true);

    emitPlay(element);
    expect(state.paused).toBe(true);
    expect(screen.getByRole("button", { name: "Roll reel" })).toBeInTheDocument();
  });

  it("turns a native error into a disabled fallback without hiding Freight content", () => {
    const { container, rerender } = render(<ManagedReel isActive />);
    const element = video(container);
    const state = stateFor(element);

    fireEvent.error(element);
    expect(state.paused).toBe(true);
    expect(screen.getByRole("button", { name: "Video unavailable" })).toBeDisabled();
    expect(container).toHaveTextContent("Embedded video");
    expect(container).toHaveTextContent("reel.mp4");
    expect(container).toHaveTextContent("src:");

    rerender(<ManagedReel isActive={false} />);
    rerender(<ManagedReel isActive />);
    fireEvent.click(screen.getByRole("button", { name: "Video unavailable" }));
    expect(state.playCalls).toBe(1);
  });

  it("survives StrictMode promise replay and pauses the final owner on unmount", async () => {
    const { container, unmount } = render(
      <StrictMode>
        <ManagedReel isActive />
      </StrictMode>,
    );
    const element = video(container);
    const state = stateFor(element);

    expect(state.playCalls).toBe(2);
    await settle(state.attempts[1]);
    const pausesBeforeStale = state.pauseCalls;
    await settle(state.attempts[0]);
    expect(state.pauseCalls).toBe(pausesBeforeStale);
    emitPlay(element);
    expect(screen.getByRole("button", { name: "Pause reel" })).toBeInTheDocument();

    unmount();
    expect(state.paused).toBe(true);
    expect(state.pauseCalls).toBeGreaterThan(pausesBeforeStale);
  });

  it("keeps an unmanaged direct render active-compatible", () => {
    const { container } = render(<ReelSlide />);
    expect(stateFor(video(container)).playCalls).toBe(1);
  });
});
