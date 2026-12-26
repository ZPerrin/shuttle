import { StrictMode } from "react";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SlideLifecycleProvider,
  type SlideLifecycleState,
} from "../../../webapp/src/slides/slideLifecycle";
import { BounceSlide } from "./BounceSlide";

class ControlledRafClock {
  private nextId = 1;
  readonly pending = new Map<number, FrameRequestCallback>();
  readonly cancelled: number[] = [];

  readonly request = vi.fn((callback: FrameRequestCallback) => {
    const id = this.nextId++;
    this.pending.set(id, callback);
    return id;
  });

  readonly cancel = vi.fn((id: number) => {
    this.cancelled.push(id);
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

  readonly observed = new Set<Element>();

  constructor(readonly callback: ResizeObserverCallback) {}

  observe(target: Element) {
    this.observed.add(target);
    InstrumentedResizeObserver.active.add(this);
  }

  disconnect() {
    this.observed.clear();
    InstrumentedResizeObserver.active.delete(this);
  }

  static reset() {
    InstrumentedResizeObserver.active.clear();
  }
}

function lifecycleState(isActive: boolean): SlideLifecycleState {
  return {
    slideId: "spectra-bounce",
    scene: "canvas",
    isActive,
    reason: isActive ? "canvas-foreground" : "canvas-covered",
  };
}

function ManagedBounce({ isActive }: { isActive: boolean }) {
  return (
    <SlideLifecycleProvider state={lifecycleState(isActive)}>
      <BounceSlide />
    </SlideLifecycleProvider>
  );
}

describe("BounceSlide lifecycle ownership", () => {
  let clock: ControlledRafClock;
  let motionAllowed: boolean;

  beforeEach(() => {
    clock = new ControlledRafClock();
    motionAllowed = true;
    InstrumentedResizeObserver.reset();
    vi.useFakeTimers();
    vi.stubGlobal("ResizeObserver", InstrumentedResizeObserver);
    vi.stubGlobal("requestAnimationFrame", clock.request);
    vi.stubGlobal("cancelAnimationFrame", clock.cancel);
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: motionAllowed })));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("transfers the animation and resize owner with lifecycle activity", () => {
    const { rerender, unmount } = render(<ManagedBounce isActive />);

    expect(clock.pending.size).toBe(1);
    expect(InstrumentedResizeObserver.active.size).toBe(1);

    rerender(<ManagedBounce isActive={false} />);

    expect(clock.pending.size).toBe(0);
    expect(InstrumentedResizeObserver.active.size).toBe(0);
    expect(clock.cancel).toHaveBeenCalledTimes(1);

    rerender(<ManagedBounce isActive />);

    expect(clock.pending.size).toBe(1);
    expect(InstrumentedResizeObserver.active.size).toBe(1);

    unmount();
    expect(clock.pending.size).toBe(0);
    expect(InstrumentedResizeObserver.active.size).toBe(0);
  });

  it("clears a pending corner-flash timeout when its owner becomes inactive", () => {
    const { rerender } = render(<ManagedBounce isActive />);

    act(() => clock.runNext(50));
    expect(vi.getTimerCount()).toBe(1);

    rerender(<ManagedBounce isActive={false} />);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps reduced motion as a centered still without disposable owners", () => {
    motionAllowed = false;
    const { container } = render(<ManagedBounce isActive />);

    expect(clock.pending.size).toBe(0);
    expect(InstrumentedResizeObserver.active.size).toBe(0);
    expect(container.querySelector<HTMLElement>(".sp-dvd-logo")?.style.transform).toBe(
      "translate3d(0px, 0px, 0)",
    );
  });

  it("settles to one owner under StrictMode and retires it on unmount", () => {
    const { unmount } = render(
      <StrictMode>
        <ManagedBounce isActive />
      </StrictMode>,
    );

    expect(clock.pending.size).toBe(1);
    expect(InstrumentedResizeObserver.active.size).toBe(1);

    unmount();
    expect(clock.pending.size).toBe(0);
    expect(InstrumentedResizeObserver.active.size).toBe(0);
  });
});
