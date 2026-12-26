import { StrictMode } from "react";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SlideLifecycleProvider,
  type SlideLifecycleState,
} from "../../../webapp/src/slides/slideLifecycle";
import { PlasmaSlide } from "./PlasmaSlide";

const motionPreference = vi.hoisted(() => ({ reduced: false }));

vi.mock("motion/react", () => ({
  useReducedMotion: () => motionPreference.reduced,
}));

type RendererMode = "webgl" | "program-failure" | "canvas2d" | "unavailable";

type GlRecord = {
  canvas: HTMLCanvasElement;
  context: WebGLRenderingContext;
  draws: number;
  lost: boolean;
  uniformTimes: number[];
};

type Canvas2dRecord = {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  draws: number;
};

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

  firstCallback() {
    return this.pending.values().next().value as FrameRequestCallback | undefined;
  }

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
  static instances: InstrumentedResizeObserver[] = [];

  readonly observed = new Set<Element>();

  constructor(readonly callback: ResizeObserverCallback) {
    InstrumentedResizeObserver.instances.push(this);
  }

  observe(target: Element) {
    this.observed.add(target);
    InstrumentedResizeObserver.active.add(this);
  }

  unobserve(target: Element) {
    this.observed.delete(target);
    if (this.observed.size === 0) InstrumentedResizeObserver.active.delete(this);
  }

  disconnect() {
    this.observed.clear();
    InstrumentedResizeObserver.active.delete(this);
  }

  fire() {
    this.callback([], this as unknown as ResizeObserver);
  }

  static reset() {
    InstrumentedResizeObserver.active.clear();
    InstrumentedResizeObserver.instances = [];
  }
}

function lifecycleState(
  scene: "canvas" | "presentation",
  isActive: boolean,
): SlideLifecycleState {
  return {
    slideId: "spectra-plasma",
    scene,
    isActive,
    reason: scene === "presentation"
      ? "presentation-foreground"
      : isActive
        ? "canvas-foreground"
        : "canvas-covered",
  };
}

function ManagedPlasma({
  scene = "canvas",
  isActive,
}: {
  scene?: "canvas" | "presentation";
  isActive: boolean;
}) {
  return (
    <SlideLifecycleProvider state={lifecycleState(scene, isActive)}>
      <PlasmaSlide />
    </SlideLifecycleProvider>
  );
}

describe("PlasmaSlide lifecycle ownership", () => {
  let rendererMode: RendererMode;
  let clock: ControlledRafClock;
  let now: number;
  let hidden: boolean;
  let glRecords: GlRecord[];
  let canvas2dRecords: Canvas2dRecord[];
  let addDocumentListener: ReturnType<typeof vi.spyOn>;
  let removeDocumentListener: ReturnType<typeof vi.spyOn>;

  const visibilityListenerBalance = () => {
    const active = new Set<unknown>();
    for (const [name, listener] of addDocumentListener.mock.calls) {
      if (name === "visibilitychange") active.add(listener);
    }
    for (const [name, listener] of removeDocumentListener.mock.calls) {
      if (name === "visibilitychange") active.delete(listener);
    }
    return active.size;
  };

  beforeEach(() => {
    rendererMode = "webgl";
    motionPreference.reduced = false;
    clock = new ControlledRafClock();
    now = 0;
    hidden = false;
    glRecords = [];
    canvas2dRecords = [];
    InstrumentedResizeObserver.reset();

    vi.stubGlobal("ResizeObserver", InstrumentedResizeObserver);
    vi.stubGlobal("requestAnimationFrame", clock.request);
    vi.stubGlobal("cancelAnimationFrame", clock.cancel);
    vi.spyOn(performance, "now").mockImplementation(() => now);
    vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
    addDocumentListener = vi.spyOn(document, "addEventListener");
    removeDocumentListener = vi.spyOn(document, "removeEventListener");

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      function getContext(this: HTMLCanvasElement, contextId: string) {
        if (contextId === "webgl") {
          if (rendererMode === "canvas2d" || rendererMode === "unavailable") {
            return null;
          }

          const record: GlRecord = {
            canvas: this,
            context: null as unknown as WebGLRenderingContext,
            draws: 0,
            lost: false,
            uniformTimes: [] as number[],
          };
          const compileSucceeds = rendererMode !== "program-failure";
          const context = {
            ARRAY_BUFFER: 0x8892,
            COMPILE_STATUS: 0x8b81,
            FLOAT: 0x1406,
            FRAGMENT_SHADER: 0x8b30,
            LINK_STATUS: 0x8b82,
            STATIC_DRAW: 0x88e4,
            TRIANGLES: 0x0004,
            VERTEX_SHADER: 0x8b31,
            attachShader: vi.fn(),
            bindBuffer: vi.fn(),
            bufferData: vi.fn(),
            compileShader: vi.fn(),
            createBuffer: vi.fn(() => ({})),
            createProgram: vi.fn(() => ({})),
            createShader: vi.fn(() => ({})),
            deleteProgram: vi.fn(),
            deleteShader: vi.fn(),
            drawArrays: vi.fn(() => {
              record.draws += 1;
            }),
            enableVertexAttribArray: vi.fn(),
            getAttribLocation: vi.fn(() => 0),
            getExtension: vi.fn((name: string) =>
              name === "WEBGL_lose_context"
                ? {
                    loseContext: vi.fn(() => {
                      record.lost = true;
                    }),
                  }
                : null,
            ),
            getProgramParameter: vi.fn(() => true),
            getShaderParameter: vi.fn(() => compileSucceeds),
            getUniformLocation: vi.fn(() => ({})),
            isContextLost: vi.fn(() => record.lost),
            linkProgram: vi.fn(),
            shaderSource: vi.fn(),
            uniform1f: vi.fn((_location: WebGLUniformLocation | null, value: number) => {
              record.uniformTimes.push(value);
            }),
            uniform2f: vi.fn(),
            useProgram: vi.fn(),
            vertexAttribPointer: vi.fn(),
            viewport: vi.fn(),
          } as unknown as WebGLRenderingContext;
          record.context = context;
          glRecords.push(record);
          return context;
        }

        if (contextId === "2d" && rendererMode !== "unavailable") {
          const record: Canvas2dRecord = {
            canvas: this,
            context: null as unknown as CanvasRenderingContext2D,
            draws: 0,
          };
          const context = {
            fillStyle: "",
            fillRect: vi.fn(() => {
              record.draws += 1;
            }),
          } as unknown as CanvasRenderingContext2D;
          record.context = context;
          canvas2dRecords.push(record);
          return context;
        }

        return null;
      } as typeof HTMLCanvasElement.prototype.getContext,
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("owns one active WebGL resource set, tears it down, and resumes retained phase", () => {
    const { container, rerender } = render(<ManagedPlasma isActive />);
    const firstCanvas = container.querySelector(".sp-canvas") as HTMLCanvasElement;
    const firstGl = glRecords[0];

    expect(firstCanvas).toHaveAttribute("data-renderer", "webgl");
    expect(firstGl.canvas).toBe(firstCanvas);
    expect(firstGl.draws).toBe(1);
    expect(firstGl.uniformTimes).toEqual([14.5]);
    expect(firstCanvas.width).toBe(1);
    expect(firstCanvas.height).toBe(1);
    expect(InstrumentedResizeObserver.active.size).toBe(1);
    expect(visibilityListenerBalance()).toBe(1);
    expect(clock.pending.size).toBe(1);

    const staleFrame = clock.firstCallback();
    now = 2_500;
    rerender(<ManagedPlasma isActive={false} />);

    expect(firstCanvas.isConnected).toBe(false);
    expect(firstGl.lost).toBe(true);
    expect(InstrumentedResizeObserver.active.size).toBe(0);
    expect(visibilityListenerBalance()).toBe(0);
    expect(clock.pending.size).toBe(0);

    const drawsAfterCleanup = firstGl.draws;
    staleFrame?.(now);
    expect(firstGl.draws).toBe(drawsAfterCleanup);
    expect(clock.pending.size).toBe(0);

    now = 10_000;
    rerender(<ManagedPlasma isActive />);
    const secondCanvas = container.querySelector(".sp-canvas") as HTMLCanvasElement;
    const secondGl = glRecords[1];

    expect(secondCanvas).not.toBe(firstCanvas);
    expect(secondGl.context).not.toBe(firstGl.context);
    expect(secondCanvas.isConnected).toBe(true);
    expect(secondGl.lost).toBe(false);
    expect(secondGl.uniformTimes[0]).toBeCloseTo(17, 5);
    expect(InstrumentedResizeObserver.active.size).toBe(1);
    expect(visibilityListenerBalance()).toBe(1);
    expect(clock.pending.size).toBe(1);
  });

  it("keeps canvas and presentation phases independent across owner transfer", () => {
    function OwnedScenes({ presenting }: { presenting: boolean }) {
      return (
        <>
          <div data-testid="canvas-copy">
            <ManagedPlasma scene="canvas" isActive={!presenting} />
          </div>
          {presenting ? (
            <div data-testid="presentation-copy">
              <ManagedPlasma scene="presentation" isActive />
            </div>
          ) : null}
        </>
      );
    }

    const { container, rerender } = render(<OwnedScenes presenting={false} />);
    const retainedCanvas = container.querySelector(".sp-canvas") as HTMLCanvasElement;
    now = 3_000;
    rerender(<OwnedScenes presenting />);

    expect(retainedCanvas.isConnected).toBe(false);
    expect(container.querySelectorAll(".sp-canvas")).toHaveLength(1);
    expect(glRecords[1].uniformTimes[0]).toBe(14.5);

    now = 20_000;
    rerender(<OwnedScenes presenting={false} />);
    expect(container.querySelectorAll(".sp-canvas")).toHaveLength(1);
    expect(glRecords[2].uniformTimes[0]).toBeCloseTo(17.5, 5);
    expect(glRecords[1].lost).toBe(true);
  });

  it("retires a failed WebGL canvas and recreates the 2D fallback per activation", () => {
    rendererMode = "program-failure";
    const { container, rerender } = render(<ManagedPlasma isActive />);
    const partialGl = glRecords[0];
    const firstFallback = container.querySelector(".sp-canvas") as HTMLCanvasElement;

    expect(partialGl.lost).toBe(true);
    expect(partialGl.canvas.isConnected).toBe(false);
    expect(firstFallback).toHaveAttribute("data-renderer", "canvas2d");
    expect(canvas2dRecords[0].canvas).toBe(firstFallback);
    expect(canvas2dRecords[0].draws).toBeGreaterThan(0);

    now = 1_000;
    rerender(<ManagedPlasma isActive={false} />);
    expect(firstFallback.isConnected).toBe(false);
    expect(clock.pending.size).toBe(0);
    expect(InstrumentedResizeObserver.active.size).toBe(0);

    now = 8_000;
    rerender(<ManagedPlasma isActive />);
    const secondFallback = container.querySelector(".sp-canvas") as HTMLCanvasElement;
    expect(secondFallback).not.toBe(firstFallback);
    expect(canvas2dRecords[1].canvas).toBe(secondFallback);
    expect(canvas2dRecords[1].draws).toBeGreaterThan(0);
    expect(clock.pending.size).toBe(1);
  });

  it("renders the canonical reduced-motion still and resumes the retained moving phase", () => {
    const { container, rerender } = render(<ManagedPlasma isActive />);
    now = 2_000;
    motionPreference.reduced = true;
    rerender(<ManagedPlasma isActive />);

    const reducedCanvas = container.querySelector(".sp-canvas") as HTMLCanvasElement;
    const reducedGl = glRecords[1];
    expect(reducedCanvas).toHaveAttribute("data-renderer", "webgl");
    expect(reducedGl.uniformTimes).toEqual([14.5]);
    expect(clock.pending.size).toBe(0);
    expect(visibilityListenerBalance()).toBe(0);
    expect(InstrumentedResizeObserver.active.size).toBe(1);

    now = 10_000;
    rerender(<ManagedPlasma isActive={false} />);
    expect(reducedCanvas.isConnected).toBe(false);
    expect(reducedGl.lost).toBe(true);
    expect(InstrumentedResizeObserver.active.size).toBe(0);

    now = 12_000;
    rerender(<ManagedPlasma isActive />);
    expect(glRecords[2].uniformTimes).toEqual([14.5]);
    expect(clock.pending.size).toBe(0);

    now = 20_000;
    motionPreference.reduced = false;
    rerender(<ManagedPlasma isActive />);
    expect(glRecords[3].uniformTimes[0]).toBeCloseTo(16.5, 5);
    expect(clock.pending.size).toBe(1);
    expect(visibilityListenerBalance()).toBe(1);

    rerender(<ManagedPlasma isActive={false} />);
    expect(container.querySelector(".sp-canvas")).toBeNull();
    expect(glRecords[3].lost).toBe(true);
    expect(InstrumentedResizeObserver.active.size).toBe(0);
  });

  it("preserves the shipped visibility stop/restart behavior on one live context", () => {
    const { container } = render(<ManagedPlasma isActive />);
    const canvas = container.querySelector(".sp-canvas") as HTMLCanvasElement;
    const gl = glRecords[0];

    hidden = true;
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(clock.pending.size).toBe(0);
    expect(canvas.isConnected).toBe(true);
    expect(gl.lost).toBe(false);
    expect(InstrumentedResizeObserver.active.size).toBe(1);
    expect(visibilityListenerBalance()).toBe(1);

    now = 10_000;
    hidden = false;
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(clock.pending.size).toBe(1);
    expect(glRecords).toHaveLength(1);

    act(() => clock.runNext(now));
    expect(gl.uniformTimes.at(-1)).toBeCloseTo(24.5, 5);
    expect(clock.pending.size).toBe(1);
  });

  it("leaves one settled resource set after StrictMode replay and no unmount leaks", () => {
    const { container, unmount } = render(
      <StrictMode>
        <ManagedPlasma isActive />
      </StrictMode>,
    );

    expect(glRecords).toHaveLength(2);
    expect(glRecords[0].lost).toBe(true);
    expect(glRecords[0].canvas.isConnected).toBe(false);
    expect(glRecords[1].lost).toBe(false);
    expect(container.querySelectorAll(".sp-canvas")).toHaveLength(1);
    expect(InstrumentedResizeObserver.active.size).toBe(1);
    expect(visibilityListenerBalance()).toBe(1);
    expect(clock.pending.size).toBe(1);

    unmount();
    expect(glRecords[1].lost).toBe(true);
    expect(InstrumentedResizeObserver.active.size).toBe(0);
    expect(visibilityListenerBalance()).toBe(0);
    expect(clock.pending.size).toBe(0);
  });

  it("keeps an unmanaged direct render active and a rendererless shell nonblank", () => {
    rendererMode = "unavailable";
    const { container } = render(<PlasmaSlide />);

    expect(container.querySelector(".sp-canvas")).toHaveAttribute(
      "data-renderer",
      "canvas2d",
    );
    expect(container.querySelector(".sp-grain")).not.toBeNull();
    expect(container.querySelector(".sp-vignette")).not.toBeNull();
    expect(container).toHaveTextContent("Spectra 02");
    expect(InstrumentedResizeObserver.active.size).toBe(1);
    expect(clock.pending.size).toBe(1);
  });
});
