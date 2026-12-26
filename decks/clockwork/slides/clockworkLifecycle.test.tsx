import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SlideLifecycleProvider,
  type SlideLifecycleState,
} from "../../../webapp/src/slides/slideLifecycle";
import { EpicyclesPlate } from "./EpicyclesPlate";
import { EscapementPlate } from "./EscapementPlate";
import { LinkagePlate } from "./LinkagePlate";
import { TitlePlate } from "./TitlePlate";
import { TrainPlate } from "./TrainPlate";

class ControlledRafClock {
  private nextId = 1;
  readonly pending = new Map<number, FrameRequestCallback>();
  readonly request = vi.fn((callback: FrameRequestCallback) => {
    const id = this.nextId++;
    this.pending.set(id, callback);
    return id;
  });
  readonly cancel = vi.fn((id: number) => this.pending.delete(id));
}

const lifecycleState = (isActive: boolean): SlideLifecycleState => ({
  slideId: "clockwork-test",
  scene: "canvas",
  isActive,
  reason: isActive ? "canvas-foreground" : "canvas-covered",
});

function ManagedPlates({ isActive }: { isActive: boolean }) {
  const state = lifecycleState(isActive);
  return (
    <>
      {[TitlePlate, TrainPlate, LinkagePlate, EscapementPlate, EpicyclesPlate].map((Plate, index) => (
        <SlideLifecycleProvider key={index} state={state}>
          <Plate />
        </SlideLifecycleProvider>
      ))}
    </>
  );
}

function ManagedLinkage({ isActive }: { isActive: boolean }) {
  return (
    <SlideLifecycleProvider state={lifecycleState(isActive)}>
      <LinkagePlate />
    </SlideLifecycleProvider>
  );
}

describe("Clockwork lifecycle ownership", () => {
  let clock: ControlledRafClock;
  let mediaQuery: {
    matches: boolean;
    addEventListener: ReturnType<typeof vi.fn>;
    removeEventListener: ReturnType<typeof vi.fn>;
  };
  let addDocumentListener: ReturnType<typeof vi.spyOn>;
  let removeDocumentListener: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    clock = new ControlledRafClock();
    mediaQuery = {
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery));
    vi.stubGlobal("requestAnimationFrame", clock.request);
    vi.stubGlobal("cancelAnimationFrame", clock.cancel);
    vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    addDocumentListener = vi.spyOn(document, "addEventListener");
    removeDocumentListener = vi.spyOn(document, "removeEventListener");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("starts and retires shared motion resources for all five plates on lifecycle transfer", () => {
    const { rerender } = render(<ManagedPlates isActive={false} />);

    expect(clock.request).not.toHaveBeenCalled();
    expect(mediaQuery.addEventListener).not.toHaveBeenCalled();
    expect(addDocumentListener.mock.calls.filter((call: unknown[]) => call[0] === "visibilitychange")).toHaveLength(0);

    rerender(<ManagedPlates isActive />);

    expect(clock.request).toHaveBeenCalledTimes(5);
    expect(mediaQuery.addEventListener).toHaveBeenCalledTimes(5);
    expect(addDocumentListener.mock.calls.filter((call: unknown[]) => call[0] === "visibilitychange")).toHaveLength(5);

    rerender(<ManagedPlates isActive={false} />);

    expect(clock.cancel).toHaveBeenCalledTimes(5);
    expect(mediaQuery.removeEventListener).toHaveBeenCalledTimes(5);
    expect(removeDocumentListener.mock.calls.filter((call: unknown[]) => call[0] === "visibilitychange")).toHaveLength(5);

    rerender(<ManagedPlates isActive />);
    expect(clock.request).toHaveBeenCalledTimes(10);
  });

  it("retires an in-flight Linkage drag and does not claim a pointer while inactive", () => {
    const { container, rerender } = render(<ManagedLinkage isActive />);
    const pivot = container.querySelector(".clockwork-pivot") as SVGGElement & {
      setPointerCapture: (pointerId: number) => void;
      hasPointerCapture: (pointerId: number) => boolean;
      releasePointerCapture: (pointerId: number) => void;
    };
    const setPointerCapture = vi.fn();
    const releasePointerCapture = vi.fn();
    pivot.setPointerCapture = setPointerCapture;
    pivot.hasPointerCapture = vi.fn(() => true);
    pivot.releasePointerCapture = releasePointerCapture;

    fireEvent.pointerDown(pivot, { pointerId: 7 });
    expect(setPointerCapture).toHaveBeenCalledWith(7);

    act(() => rerender(<ManagedLinkage isActive={false} />));
    expect(releasePointerCapture).toHaveBeenCalledWith(7);

    fireEvent.pointerDown(pivot, { pointerId: 8 });
    expect(setPointerCapture).toHaveBeenCalledTimes(1);
  });
});
