import { StrictMode } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SlideLifecycleProvider,
  type SlideLifecycleState,
} from "../../../webapp/src/slides/slideLifecycle";
import { LifeSlide } from "./LifeSlide";

class ControlledRafClock {
  private nextId = 1;
  readonly pending = new Map<number, FrameRequestCallback>();

  readonly request = vi.fn((callback: FrameRequestCallback) => {
    const id = this.nextId++;
    this.pending.set(id, callback);
    return id;
  });

  readonly cancel = vi.fn((id: number) => {
    this.pending.delete(id);
  });

  runNext(timestamp: number) {
    const entry = this.pending.entries().next().value as
      | [number, FrameRequestCallback]
      | undefined;
    if (!entry) return;
    this.pending.delete(entry[0]);
    entry[1](timestamp);
  }
}

class InstrumentedResizeObserver {
  static active = new Set<InstrumentedResizeObserver>();

  constructor(readonly callback: ResizeObserverCallback) {}

  observe() {
    InstrumentedResizeObserver.active.add(this);
  }

  disconnect() {
    InstrumentedResizeObserver.active.delete(this);
  }

  static reset() {
    InstrumentedResizeObserver.active.clear();
  }
}

function lifecycleState(isResourceActive: boolean): SlideLifecycleState {
  return {
    slideId: "spectra-life",
    scene: "canvas",
    isActive: true,
    isVisible: isResourceActive,
    isResourceActive,
    reason: isResourceActive ? "canvas-foreground" : "canvas-offscreen",
  };
}

function ManagedLife({ isResourceActive }: { isResourceActive: boolean }) {
  return (
    <SlideLifecycleProvider state={lifecycleState(isResourceActive)}>
      <LifeSlide />
    </SlideLifecycleProvider>
  );
}

describe("LifeSlide viewport lifecycle", () => {
  let clock: ControlledRafClock;
  let now: number;

  beforeEach(() => {
    clock = new ControlledRafClock();
    now = 0;
    InstrumentedResizeObserver.reset();
    vi.stubGlobal("ResizeObserver", InstrumentedResizeObserver);
    vi.stubGlobal("requestAnimationFrame", clock.request);
    vi.stubGlobal("cancelAnimationFrame", clock.cancel);
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    vi.spyOn(performance, "now").mockImplementation(() => now);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      () =>
        ({
          arcTo: vi.fn(),
          beginPath: vi.fn(),
          clearRect: vi.fn(),
          closePath: vi.fn(),
          drawImage: vi.fn(),
          fill: vi.fn(),
          moveTo: vi.fn(),
          setTransform: vi.fn(),
        }) as unknown as CanvasRenderingContext2D,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("pauses disposable work offscreen and resumes its retained generation without catch-up", () => {
    const { container, rerender } = render(<ManagedLife isResourceActive />);
    const host = container.querySelector<HTMLElement>(".spectra-life")!;

    expect(clock.pending.size).toBe(1);
    expect(InstrumentedResizeObserver.active.size).toBe(1);

    act(() => clock.runNext(120));
    expect(screen.getByText(/gen 001/)).toBeInTheDocument();

    rerender(<ManagedLife isResourceActive={false} />);

    expect(clock.pending.size).toBe(0);
    expect(InstrumentedResizeObserver.active.size).toBe(0);
    fireEvent.pointerMove(host, { clientX: 1, clientY: 1 });
    expect(clock.pending.size).toBe(0);

    now = 120;
    rerender(<ManagedLife isResourceActive />);

    expect(clock.pending.size).toBe(1);
    expect(InstrumentedResizeObserver.active.size).toBe(1);
    act(() => clock.runNext(125));
    expect(screen.getByText(/gen 001/)).toBeInTheDocument();

    act(() => clock.runNext(235));
    expect(screen.getByText(/gen 002/)).toBeInTheDocument();
  });

  it("settles to one owner in StrictMode and retires it on unmount", () => {
    const { unmount } = render(
      <StrictMode>
        <ManagedLife isResourceActive />
      </StrictMode>,
    );

    expect(clock.pending.size).toBe(1);
    expect(InstrumentedResizeObserver.active.size).toBe(1);

    unmount();

    expect(clock.pending.size).toBe(0);
    expect(InstrumentedResizeObserver.active.size).toBe(0);
  });
});
