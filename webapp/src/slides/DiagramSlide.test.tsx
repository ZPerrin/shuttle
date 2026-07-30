import { StrictMode } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DiagramSlide, diagramPointFromClient } from "./DiagramSlide";
import {
  CommittedDiagramSvgProvider,
  useCommittedDiagramSvg,
} from "./committedDiagramSvg";
import { DrilldownContext } from "./drilldownContext";
import {
  SlideLifecycleProvider,
  type SlideLifecycleState,
} from "./slideLifecycle";
import type { SlideDefinition } from "./types";

const authoringControlMocks = vi.hoisted(() => ({
  done: vi.fn(),
  toggleBindings: vi.fn(),
  finishCommit: null as null | (() => void),
}));

vi.mock("../drawing/DrawingSurface", async () => {
  const React = await import("react");

  return {
    DrawingSurface({
      onControls,
      onExit,
      onCommittedSvg,
      onSaveState,
    }: {
      onControls: (controls: unknown) => void;
      onExit?: (handoff: null) => void;
      onCommittedSvg: (svg: string) => void;
      onSaveState: (state: "idle" | "saving" | "saved" | "error") => void;
    }) {
      React.useEffect(() => {
        onControls({
          zoomIn: vi.fn(),
          zoomOut: vi.fn(),
          reset: vi.fn(),
          toggleBindings: authoringControlMocks.toggleBindings,
          setTheme: vi.fn(),
          done: async () => {
            authoringControlMocks.done();
            onExit?.(null);
          },
        });

        return () => onControls(null);
      }, [onControls, onExit]);

      return (
        <>
          <input aria-label="Mock diagram editor" />
          <button
            aria-label="Mock commit drawing"
            onClick={() => {
              onSaveState("saving");
              authoringControlMocks.finishCommit = () => {
                onCommittedSvg(
                  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><g data-element-id="saved"></g></svg>',
                );
                onSaveState("saved");
              };
            }}
          />
        </>
      );
    },
  };
});

const svgMarkup =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">' +
  '<g data-element-id="a" data-bound-slides="s1 s2"><rect data-hit-surface="" x="10" y="10" width="100" height="50"></rect></g>' +
  '<g data-element-id="b"><rect x="200" y="10" width="100" height="50"></rect></g>' +
  "</svg>";

const detailSlides: SlideDefinition[] = [
  { id: "s1", x: 0, y: 0, width: 400, height: 300, content: <p>Detail one</p> },
  { id: "s2", x: 0, y: 0, width: 400, height: 300, content: <p>Detail two</p> },
];

function renderSlide() {
  return render(
    <DiagramSlide svgMarkup={svgMarkup} slides={detailSlides} title="Demo diagram" />,
  );
}

// The dev canvas scene and the exported artifact host both drive the actual
// run (resolving ids, walking, popping out) through `drilldownRun.ts` and
// their own `CanvasSubject`/route state — see `CanvasScene.test.ts` and
// `PresentationApp.test.tsx`. DiagramSlide's own contract ends at "parse the
// click's bound ids, hand them raw to whichever host is listening"; these
// tests cover only that handoff.
function renderWithDrilldown(startRun: (runSlideIds: string[]) => void) {
  return render(
    <DrilldownContext.Provider value={{ startRun }}>
      <DiagramSlide svgMarkup={svgMarkup} slides={detailSlides} title="Demo diagram" />
    </DrilldownContext.Provider>,
  );
}

function lifecycleState(
  scene: "canvas" | "presentation",
  isActive: boolean,
  slideId = "diagram",
): SlideLifecycleState {
  return {
    slideId,
    scene,
    isActive,
    reason: scene === "presentation"
      ? "presentation-foreground"
      : isActive
        ? "canvas-foreground"
        : "canvas-covered",
  };
}

function ManagedDiagram({
  scene,
  isActive,
  title,
  deckId,
  startRun,
  activeCard = true,
}: {
  scene: "canvas" | "presentation";
  isActive: boolean;
  title: string;
  deckId?: string;
  startRun?: (runSlideIds: string[]) => void;
  activeCard?: boolean;
}) {
  const diagram = (
    <SlideLifecycleProvider state={lifecycleState(scene, isActive)}>
      <DrilldownContext.Provider value={{ startRun: startRun ?? vi.fn() }}>
        <DiagramSlide
          svgMarkup={svgMarkup}
          slides={detailSlides}
          title={title}
          deckId={deckId}
        />
      </DrilldownContext.Provider>
    </SlideLifecycleProvider>
  );

  return scene === "canvas" ? (
    <div className="slide-node" data-active={activeCard ? "true" : "false"}>
      {diagram}
    </div>
  ) : diagram;
}

class InstrumentedResizeObserver {
  static active = new Set<InstrumentedResizeObserver>();
  static instances: InstrumentedResizeObserver[] = [];

  constructor(private readonly callback: ResizeObserverCallback) {
    InstrumentedResizeObserver.instances.push(this);
  }

  observe() {
    InstrumentedResizeObserver.active.add(this);
  }

  unobserve() {}

  disconnect() {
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

function mockHitSurfaceBounds(container: HTMLElement) {
  const hitSurface = container.querySelector("[data-hit-surface]")!;
  vi.spyOn(hitSurface, "getBoundingClientRect").mockReturnValue({
    width: 100,
    height: 50,
    left: 10,
    top: 10,
    right: 110,
    bottom: 60,
    x: 10,
    y: 10,
    toJSON() {
      return this;
    },
  } as DOMRect);
}

describe("DiagramSlide", () => {
  beforeEach(() => {
    authoringControlMocks.done.mockClear();
    authoringControlMocks.toggleBindings.mockClear();
    authoringControlMocks.finishCommit = null;
    InstrumentedResizeObserver.reset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("keeps the canvas and presentation mounts on the same committed SVG after presentation exits", () => {
    const nextSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 320">' +
      '<g data-element-id="committed"><rect x="20" y="20" width="80" height="40"></rect></g>' +
      "</svg>";

    function PublishCommittedSvg() {
      const { publishCommittedSvg } = useCommittedDiagramSvg("demo");
      return <button onClick={() => publishCommittedSvg(nextSvg)}>Commit SVG</button>;
    }

    function TwoMountedScenes({ presenting }: { presenting: boolean }) {
      return (
        <CommittedDiagramSvgProvider>
          <PublishCommittedSvg />
          <div data-testid="canvas-mount">
            <ManagedDiagram
              scene="canvas"
              isActive={!presenting}
              title="Committed canvas"
              deckId="demo"
            />
          </div>
          {presenting ? (
            <div data-testid="presentation-mount">
              <ManagedDiagram
                scene="presentation"
                isActive
                title="Committed presentation"
                deckId="demo"
              />
            </div>
          ) : null}
        </CommittedDiagramSvgProvider>
      );
    }

    const { rerender } = render(<TwoMountedScenes presenting />);
    fireEvent.click(screen.getByRole("button", { name: "Commit SVG" }));

    expect(
      within(screen.getByTestId("canvas-mount")).getByLabelText("Committed canvas")
        .querySelector('[data-element-id="committed"]'),
    ).not.toBeNull();
    expect(
      within(screen.getByTestId("presentation-mount")).getByLabelText("Committed presentation")
        .querySelector('[data-element-id="committed"]'),
    ).not.toBeNull();

    // F exits presentation and reveals the already-mounted canvas copy. The
    // provider remains CanvasScene-owned, so the committed SVG stays live.
    rerender(<TwoMountedScenes presenting={false} />);
    expect(
      within(screen.getByTestId("canvas-mount")).getByLabelText("Committed canvas")
        .querySelector('[data-element-id="committed"]'),
    ).not.toBeNull();
  });

  it("transfers effects and shortcuts between explicit canvas and presentation owners", async () => {
    vi.stubGlobal("ResizeObserver", InstrumentedResizeObserver);

    function OwnedScenes({ presenting }: { presenting: boolean }) {
      return (
        <>
          <ManagedDiagram
            scene="canvas"
            isActive={!presenting}
            title="Canvas diagram"
            deckId="demo"
          />
          {presenting ? (
            <ManagedDiagram
              scene="presentation"
              isActive
              title="Presented diagram"
              deckId="demo"
            />
          ) : null}
        </>
      );
    }

    const { rerender } = render(<OwnedScenes presenting />);
    expect(InstrumentedResizeObserver.active.size).toBe(1);

    const canvasCopy = screen.getByLabelText("Canvas diagram");
    const presentationCopy = screen.getByLabelText("Presented diagram");
    const inactiveWheel = new WheelEvent("wheel", {
      bubbles: true,
      cancelable: true,
      deltaY: 40,
    });
    canvasCopy.dispatchEvent(inactiveWheel);
    expect(inactiveWheel.defaultPrevented).toBe(false);

    const activeWheel = new WheelEvent("wheel", {
      bubbles: true,
      cancelable: true,
      deltaY: 40,
    });
    presentationCopy.dispatchEvent(activeWheel);
    expect(activeWheel.defaultPrevented).toBe(true);

    fireEvent.keyDown(window, { key: "a" });
    expect(await screen.findAllByLabelText("Mock diagram editor")).toHaveLength(1);
    expect(
      within(screen.getByLabelText("Presented diagram").closest(".diagram-slide")!)
        .getByLabelText("Mock diagram editor"),
    ).toBeInTheDocument();

    rerender(<OwnedScenes presenting={false} />);
    expect(InstrumentedResizeObserver.active.size).toBe(1);

    fireEvent.keyDown(window, { key: "a" });
    expect(await screen.findAllByLabelText("Mock diagram editor")).toHaveLength(1);
    expect(
      within(screen.getByLabelText("Canvas diagram").closest(".diagram-slide")!)
        .getByLabelText("Mock diagram editor"),
    ).toBeInTheDocument();
  });

  it("cleans disposable gestures while inactive, passes events through, and reactivates cleanly", () => {
    const startRun = vi.fn();
    const hostClick = vi.fn();
    const hostWheel = vi.fn();

    function Fixture({ isActive }: { isActive: boolean }) {
      return (
        <div onClick={hostClick} onWheel={hostWheel}>
          <ManagedDiagram
            scene="canvas"
            isActive={isActive}
            title="Managed diagram"
            deckId="managed"
            startRun={startRun}
          />
        </div>
      );
    }

    const { container, rerender } = render(<Fixture isActive />);
    const canvas = screen.getByLabelText("Managed diagram") as HTMLDivElement;
    const hoveredGroup = container.querySelector('[data-element-id="a"]')!;
    const releasePointerCapture = vi.fn();
    canvas.setPointerCapture = vi.fn();
    canvas.releasePointerCapture = releasePointerCapture;
    mockHitSurfaceBounds(container);

    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 50, clientY: 30 });
    expect(canvas).toHaveClass("has-coordinate-hotspot");
    fireEvent.pointerDown(canvas, { pointerId: 7, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(canvas, { pointerId: 7, clientX: 40, clientY: 30 });
    expect(canvas).toHaveClass("is-panning");

    const transformBeforeCover = (
      container.querySelector(".diagram-slide-world") as HTMLElement
    ).style.transform;
    rerender(<Fixture isActive={false} />);

    expect(releasePointerCapture).toHaveBeenCalledWith(7);
    expect(canvas).not.toHaveClass("is-panning");
    expect(canvas).not.toHaveClass("has-coordinate-hotspot");
    expect(hoveredGroup).not.toHaveClass("is-coordinate-hovered");

    fireEvent.wheel(canvas, { deltaX: 10, deltaY: 20 });
    fireEvent.pointerDown(canvas, { pointerId: 8, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(canvas, { pointerId: 8, clientX: 80, clientY: 80 });
    mockHitSurfaceBounds(container);
    fireEvent.click(canvas, { clientX: 50, clientY: 30 });
    fireEvent.click(screen.getByRole("button", { name: /^Switch diagram to light/ }));
    fireEvent.click(screen.getByRole("button", { name: "Author this diagram" }));

    expect(
      (container.querySelector(".diagram-slide-world") as HTMLElement).style.transform,
    ).toBe(transformBeforeCover);
    expect(
      container.querySelector(".diagram-slide"),
    ).toHaveAttribute("data-diagram-theme", "dark");
    expect(startRun).not.toHaveBeenCalled();
    expect(hostWheel).toHaveBeenCalledTimes(1);
    expect(hostClick).toHaveBeenCalledTimes(2);

    rerender(<Fixture isActive />);
    mockHitSurfaceBounds(container);
    fireEvent.click(canvas, { clientX: 50, clientY: 30 });
    expect(startRun).toHaveBeenCalledWith(["s1", "s2"]);
  });

  it("observes only while active and recomputes fit immediately on reactivation", () => {
    vi.stubGlobal("ResizeObserver", InstrumentedResizeObserver);

    function Fixture({ isActive }: { isActive: boolean }) {
      return (
        <ManagedDiagram
          scene="canvas"
          isActive={isActive}
          title="Resizable diagram"
        />
      );
    }

    const { container, rerender } = render(<Fixture isActive />);
    const canvas = screen.getByLabelText("Resizable diagram");
    Object.defineProperties(canvas, {
      clientWidth: { value: 800, configurable: true },
      clientHeight: { value: 600, configurable: true },
    });
    const observer = [...InstrumentedResizeObserver.active][0];
    act(() => observer.fire());
    const firstTransform = (
      container.querySelector(".diagram-slide-world") as HTMLElement
    ).style.transform;

    rerender(<Fixture isActive={false} />);
    expect(InstrumentedResizeObserver.active.size).toBe(0);
    Object.defineProperties(canvas, {
      clientWidth: { value: 400, configurable: true },
      clientHeight: { value: 300, configurable: true },
    });

    rerender(<Fixture isActive />);
    expect(InstrumentedResizeObserver.active.size).toBe(1);
    expect(
      (container.querySelector(".diagram-slide-world") as HTMLElement).style.transform,
    ).not.toBe(firstTransform);
  });

  it("keeps preview camera and theme scene-local across ownership transfer", () => {
    function OwnedScenes({ presenting }: { presenting: boolean }) {
      return (
        <>
          <div data-testid="local-canvas">
            <ManagedDiagram
              scene="canvas"
              isActive={!presenting}
              title="Local canvas"
            />
          </div>
          {presenting ? (
            <div data-testid="local-presentation">
              <ManagedDiagram
                scene="presentation"
                isActive
                title="Local presentation"
              />
            </div>
          ) : null}
        </>
      );
    }

    const { rerender } = render(<OwnedScenes presenting />);
    const canvasRoot = within(screen.getByTestId("local-canvas"))
      .getByLabelText("Local canvas")
      .closest(".diagram-slide")!;
    const presentationRoot = within(screen.getByTestId("local-presentation"))
      .getByLabelText("Local presentation")
      .closest(".diagram-slide")!;
    const canvasTransform = (
      canvasRoot.querySelector(".diagram-slide-world") as HTMLElement
    ).style.transform;

    fireEvent.click(within(presentationRoot as HTMLElement).getByRole("button", {
      name: "Zoom in",
    }));
    fireEvent.click(within(presentationRoot as HTMLElement).getByRole("button", {
      name: /^Switch diagram to light/,
    }));

    expect(presentationRoot).toHaveAttribute("data-diagram-theme", "light");
    expect(canvasRoot).toHaveAttribute("data-diagram-theme", "dark");
    expect(
      (canvasRoot.querySelector(".diagram-slide-world") as HTMLElement).style.transform,
    ).toBe(canvasTransform);

    rerender(<OwnedScenes presenting={false} />);
    expect(screen.getByLabelText("Local canvas").closest(".diagram-slide"))
      .toHaveAttribute("data-diagram-theme", "dark");
  });

  it("retains an inactive author surface and lets an in-flight commit publish", async () => {
    vi.stubGlobal("ResizeObserver", InstrumentedResizeObserver);

    function OwnedScenes({ presenting }: { presenting: boolean }) {
      return (
        <CommittedDiagramSvgProvider>
          <div data-testid="author-canvas">
            <ManagedDiagram
              scene="canvas"
              isActive={!presenting}
              title="Author canvas"
              deckId="demo"
            />
          </div>
          {presenting ? (
            <div data-testid="author-presentation">
              <ManagedDiagram
                scene="presentation"
                isActive
                title="Author presentation"
                deckId="demo"
              />
            </div>
          ) : null}
        </CommittedDiagramSvgProvider>
      );
    }

    const { rerender } = render(<OwnedScenes presenting={false} />);
    const canvas = screen.getByLabelText("Author canvas");
    Object.defineProperties(canvas, {
      clientWidth: { value: 800, configurable: true },
      clientHeight: { value: 600, configurable: true },
    });
    act(() => [...InstrumentedResizeObserver.active][0].fire());
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    fireEvent.click(screen.getByRole("button", { name: /^Switch diagram to light/ }));
    const retainedTransform = (
      canvas.querySelector(".diagram-slide-world") as HTMLElement
    ).style.transform;

    fireEvent.click(screen.getByRole("button", { name: "Author this diagram" }));
    await screen.findByLabelText("Mock diagram editor");
    fireEvent.click(screen.getByRole("button", { name: "Mock commit drawing" }));

    rerender(<OwnedScenes presenting />);
    expect(
      within(screen.getByTestId("author-canvas")).getByLabelText("Mock diagram editor"),
    ).toBeInTheDocument();
    expect(authoringControlMocks.done).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "b" });
    fireEvent.keyDown(window, { key: "p" });
    expect(authoringControlMocks.toggleBindings).not.toHaveBeenCalled();
    expect(authoringControlMocks.done).not.toHaveBeenCalled();

    act(() => authoringControlMocks.finishCommit?.());
    expect(
      within(screen.getByTestId("author-canvas"))
        .getByLabelText("Author canvas")
        .querySelector('[data-element-id="saved"]'),
    ).not.toBeNull();
    expect(
      within(screen.getByTestId("author-presentation"))
        .getByLabelText("Author presentation")
        .querySelector('[data-element-id="saved"]'),
    ).not.toBeNull();
    expect(
      within(screen.getByTestId("author-canvas"))
        .getByLabelText("Author canvas")
        .closest(".diagram-slide"),
    ).toHaveAttribute("data-diagram-theme", "light");
    expect(
      (within(screen.getByTestId("author-canvas"))
        .getByLabelText("Author canvas")
        .querySelector(".diagram-slide-world") as HTMLElement).style.transform,
    ).toBe(retainedTransform);
    expect(InstrumentedResizeObserver.active.size).toBe(1);

    rerender(<OwnedScenes presenting={false} />);
    expect(screen.getByLabelText("Mock diagram editor")).toBeInTheDocument();
  });

  it("keeps current-card arbitration when multiple canvas diagrams are active", async () => {
    render(
      <>
        <ManagedDiagram
          scene="canvas"
          isActive
          activeCard
          title="Current card"
          deckId="current"
        />
        <ManagedDiagram
          scene="canvas"
          isActive
          activeCard={false}
          title="Other card"
          deckId="other"
        />
      </>,
    );

    fireEvent.keyDown(window, { key: "a" });
    expect(await screen.findAllByLabelText("Mock diagram editor")).toHaveLength(1);
    expect(
      within(screen.getByLabelText("Current card").closest(".diagram-slide")!)
        .getByLabelText("Mock diagram editor"),
    ).toBeInTheDocument();
  });

  it("owns one observer after StrictMode replay and leaks none when inactive or unmounted", () => {
    vi.stubGlobal("ResizeObserver", InstrumentedResizeObserver);
    const windowAdd = vi.spyOn(window, "addEventListener");
    const windowRemove = vi.spyOn(window, "removeEventListener");
    const elementAdd = vi.spyOn(HTMLElement.prototype, "addEventListener");
    const elementRemove = vi.spyOn(HTMLElement.prototype, "removeEventListener");
    const listenerBalance = (
      add: { mock: { calls: unknown[][] } },
      remove: { mock: { calls: unknown[][] } },
      eventName: string,
    ) =>
      add.mock.calls.filter(([name]) => name === eventName).length -
      remove.mock.calls.filter(([name]) => name === eventName).length;
    const ownedWheelBalance = () =>
      elementAdd.mock.calls.filter(
        ([name, , options]) =>
          name === "wheel" &&
          typeof options === "object" &&
          options !== null &&
          "passive" in options &&
          options.passive === false,
      ).length -
      elementRemove.mock.calls.filter(([name]) => name === "wheel").length;

    function Fixture({ isActive }: { isActive: boolean }) {
      return (
        <StrictMode>
          <ManagedDiagram
            scene="canvas"
            isActive={isActive}
            title="Strict diagram"
            deckId="strict"
          />
        </StrictMode>
      );
    }

    const { rerender, unmount } = render(<Fixture isActive />);
    expect(InstrumentedResizeObserver.active.size).toBe(1);
    expect(listenerBalance(windowAdd, windowRemove, "keydown")).toBe(1);
    expect(listenerBalance(elementAdd, elementRemove, "gesturestart")).toBe(1);
    expect(listenerBalance(elementAdd, elementRemove, "gesturechange")).toBe(1);
    expect(listenerBalance(elementAdd, elementRemove, "gestureend")).toBe(1);
    expect(ownedWheelBalance()).toBe(1);
    rerender(<Fixture isActive={false} />);
    expect(InstrumentedResizeObserver.active.size).toBe(0);
    expect(listenerBalance(windowAdd, windowRemove, "keydown")).toBe(0);
    expect(listenerBalance(elementAdd, elementRemove, "gesturestart")).toBe(0);
    expect(listenerBalance(elementAdd, elementRemove, "gesturechange")).toBe(0);
    expect(listenerBalance(elementAdd, elementRemove, "gestureend")).toBe(0);
    expect(ownedWheelBalance()).toBe(0);
    rerender(<Fixture isActive />);
    expect(InstrumentedResizeObserver.active.size).toBe(1);
    expect(listenerBalance(windowAdd, windowRemove, "keydown")).toBe(1);
    expect(listenerBalance(elementAdd, elementRemove, "gesturestart")).toBe(1);
    expect(ownedWheelBalance()).toBe(1);
    unmount();
    expect(InstrumentedResizeObserver.active.size).toBe(0);
    expect(listenerBalance(windowAdd, windowRemove, "keydown")).toBe(0);
    expect(listenerBalance(elementAdd, elementRemove, "gesturestart")).toBe(0);
    expect(ownedWheelBalance()).toBe(0);
  });

  it("projects client coordinates through ancestor scale and a panned, zoomed camera", () => {
    const fit = { scale: 2, left: 40, top: 30, width: 1000, height: 600 };
    const view = { x: -120, y: 80, scale: 1.5 };
    const ancestorScale = 0.5;
    const canvas = {
      clientWidth: 1000,
      getBoundingClientRect: () =>
        ({
          left: 100,
          top: 50,
          width: 500,
        }) as DOMRect,
    };
    const toClient = (x: number, y: number) => ({
      x: 100 + (fit.left + view.x + x * fit.scale * view.scale) * ancestorScale,
      y: 50 + (fit.top + view.y + y * fit.scale * view.scale) * ancestorScale,
    });

    for (const point of [
      { x: 10, y: 20 },
      { x: 110, y: 20 },
      { x: 110, y: 70 },
      { x: 10, y: 70 },
      { x: 60, y: 45 },
    ]) {
      const client = toClient(point.x, point.y);
      expect(
        diagramPointFromClient(canvas, fit, view, client.x, client.y),
      ).toEqual(point);
    }
  });

  it("renders the SVG inline with its bound groups", () => {
    const { container } = renderSlide();
    expect(container.querySelector('[data-bound-slides="s1 s2"]')).not.toBeNull();
  });

  it("starts a drill-down run through the host context on a bound group click", () => {
    const startRun = vi.fn();
    const { container } = renderWithDrilldown(startRun);
    fireEvent.click(container.querySelector('[data-element-id="a"]')!);

    expect(startRun).toHaveBeenCalledWith(["s1", "s2"]);
  });

  it("resolves a canvas-targeted click from stamped hit geometry", () => {
    const startRun = vi.fn();
    const { container } = renderWithDrilldown(startRun);
    mockHitSurfaceBounds(container);

    fireEvent.click(container.querySelector(".diagram-slide-canvas")!, {
      clientX: 50,
      clientY: 30,
    });

    expect(startRun).toHaveBeenCalledWith(["s1", "s2"]);
  });

  it("keeps coordinate drilldown immediate after a pinch", () => {
    const startRun = vi.fn();
    const { container } = renderWithDrilldown(startRun);
    const canvas = container.querySelector(".diagram-slide-canvas")!;
    mockHitSurfaceBounds(container);

    fireEvent.wheel(canvas, { deltaY: -20, ctrlKey: true, clientX: 50, clientY: 30 });
    // React refreshes the trusted innerHTML node as the transformed world
    // rerenders; restore jsdom's otherwise-missing layout geometry.
    mockHitSurfaceBounds(container);
    fireEvent.click(canvas, { clientX: 50, clientY: 30 });

    expect(startRun).toHaveBeenCalledWith(["s1", "s2"]);
  });

  it("drives the hotspot hover affordance from canvas pointer movement", () => {
    const { container } = renderSlide();
    const canvas = container.querySelector(".diagram-slide-canvas")!;
    const group = container.querySelector('[data-element-id="a"]')!;
    mockHitSurfaceBounds(container);

    fireEvent.pointerMove(canvas, { clientX: 50, clientY: 30 });
    expect(group).toHaveClass("is-coordinate-hovered");
    expect(canvas).toHaveClass("has-coordinate-hotspot");

    fireEvent.pointerMove(canvas, { clientX: 200, clientY: 200 });
    expect(group).not.toHaveClass("is-coordinate-hovered");
    expect(canvas).not.toHaveClass("has-coordinate-hotspot");
  });

  it("ignores clicks on unbound groups", () => {
    const startRun = vi.fn();
    const { container } = renderWithDrilldown(startRun);
    fireEvent.click(container.querySelector('[data-element-id="b"]')!);

    expect(startRun).not.toHaveBeenCalled();
  });

  it("does nothing when rendered outside any drill-down host (default no-op context)", () => {
    const { container } = renderSlide();

    expect(() =>
      fireEvent.click(container.querySelector('[data-element-id="a"]')!),
    ).not.toThrow();
  });

  it("starts a run from a full pointer sequence (real clicks are preceded by pointerdown)", () => {
    const startRun = vi.fn();
    const { container } = renderWithDrilldown(startRun);
    const group = container.querySelector('[data-element-id="a"]')!;

    // A real mouse click is pointerdown → pointerup → click on the same target.
    fireEvent.pointerDown(group, { pointerId: 1 });
    fireEvent.pointerUp(group, { pointerId: 1 });
    fireEvent.click(group);

    expect(startRun).toHaveBeenCalledWith(["s1", "s2"]);
  });

  it("still pans from a pointerdown on empty diagram space", () => {
    const { container } = renderSlide();
    const canvas = container.querySelector(".diagram-slide-canvas")!;

    fireEvent.pointerDown(canvas, { pointerId: 2, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(canvas, { pointerId: 2, clientX: 40, clientY: 30 });
    fireEvent.pointerUp(canvas, { pointerId: 2, clientX: 40, clientY: 30 });

    const world = container.querySelector(".diagram-slide-world") as HTMLElement;
    expect(world.style.transform).toContain("translate(30px, 20px)");
  });

  it("converts screen-space pan deltas to layout space under canvas zoom", () => {
    const { container } = renderSlide();
    const canvas = container.querySelector(".diagram-slide-canvas") as HTMLElement;

    // Simulate the canvas scene zoomed out to half size: the element's
    // screen footprint (getBoundingClientRect) is half its layout size
    // (clientWidth), as an ancestor CSS `scale(0.5)` transform would produce.
    Object.defineProperty(canvas, "clientWidth", { value: 400, configurable: true });
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
      width: 200,
      height: 150,
      left: 0,
      top: 0,
      right: 200,
      bottom: 150,
      x: 0,
      y: 0,
      toJSON() {
        return this;
      },
    } as DOMRect);

    fireEvent.pointerDown(canvas, { pointerId: 3, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(canvas, { pointerId: 3, clientX: 40, clientY: 30 });
    fireEvent.pointerUp(canvas, { pointerId: 3, clientX: 40, clientY: 30 });

    // A 30/20 screen-space delta at a 0.5 scale factor is a 60/40 layout-space
    // pan — twice the raw delta, matching the cursor 1:1 instead of drifting.
    const world = container.querySelector(".diagram-slide-world") as HTMLElement;
    expect(world.style.transform).toContain("translate(60px, 40px)");
  });

  it("lets background clicks bubble so the canvas can present the slide", () => {
    const spy = vi.fn();
    const startRun = vi.fn();
    const { container } = render(
      <div onClick={spy}>
        <DrilldownContext.Provider value={{ startRun }}>
          <DiagramSlide svgMarkup={svgMarkup} slides={detailSlides} title="Demo diagram" />
        </DrilldownContext.Provider>
      </div>,
    );

    fireEvent.click(container.querySelector(".diagram-slide-world")!);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(startRun).not.toHaveBeenCalled();

    fireEvent.click(container.querySelector('[data-element-id="a"]')!);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(startRun).toHaveBeenCalledWith(["s1", "s2"]);
  });

  it("shows the author toggle only when a deckId is provided", () => {
    const { rerender, container } = renderSlide(); // no deckId
    expect(screen.queryByRole("button", { name: "Author this diagram" })).toBeNull();

    rerender(
      <DiagramSlide svgMarkup={svgMarkup} slides={detailSlides} title="Demo diagram" deckId="demo" />,
    );
    const modeIsland = container.querySelector(".diagram-slide-mode-island") as HTMLElement;
    expect(modeIsland).not.toBeNull();
    expect(
      within(modeIsland).getByRole("button", { name: "Author this diagram" }),
    ).toBeInTheDocument();
  });

  it("advertises and handles A for Author, B for Bindings, and P for Preview", async () => {
    const { container } = render(
      <DiagramSlide
        svgMarkup={svgMarkup}
        slides={detailSlides}
        title="Demo diagram"
        deckId="demo"
      />,
    );
    const modeIsland = container.querySelector(".diagram-slide-mode-island") as HTMLElement;
    const author = within(modeIsland).getByRole("button", {
      name: "Author this diagram",
    });

    expect(author).toHaveAttribute("aria-keyshortcuts", "A");
    expect(within(author).getByText("A")).toHaveClass("chr-tab-mnemonic");

    fireEvent.keyDown(window, { key: "a" });
    await screen.findByLabelText("Mock diagram editor");

    const preview = within(modeIsland).getByRole("button", {
      name: "Preview this diagram",
    });
    const bindings = within(modeIsland).getByRole("button", {
      name: "Slide bindings",
    });
    expect(preview).toHaveAttribute("aria-keyshortcuts", "P");
    expect(bindings).toHaveAttribute("aria-keyshortcuts", "B");
    expect(within(preview).getByText("P")).toHaveClass("chr-tab-mnemonic");
    expect(within(bindings).getByText("B")).toHaveClass("chr-tab-mnemonic");

    fireEvent.keyDown(window, { key: "B" });
    expect(authoringControlMocks.toggleBindings).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: "p" });
    expect(authoringControlMocks.done).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(
        within(modeIsland).getByRole("button", { name: "Author this diagram" }),
      ).toBeInTheDocument(),
    );
  });

  it("yields plain-letter authoring shortcuts to text entry and modifier chords", async () => {
    render(
      <>
        <input aria-label="Outside text field" />
        <DiagramSlide
          svgMarkup={svgMarkup}
          slides={detailSlides}
          title="Demo diagram"
          deckId="demo"
        />
      </>,
    );

    fireEvent.keyDown(screen.getByLabelText("Outside text field"), { key: "a" });
    expect(screen.queryByLabelText("Mock diagram editor")).toBeNull();

    fireEvent.keyDown(window, { key: "a" });
    const editor = await screen.findByLabelText("Mock diagram editor");

    fireEvent.keyDown(editor, { key: "b" });
    fireEvent.keyDown(editor, { key: "p" });
    fireEvent.keyDown(window, { key: "b", metaKey: true });
    fireEvent.keyDown(window, { key: "p", ctrlKey: true });

    expect(authoringControlMocks.toggleBindings).not.toHaveBeenCalled();
    expect(authoringControlMocks.done).not.toHaveBeenCalled();
  });

  it("gives a presentation mount sole ownership of authoring shortcuts", async () => {
    render(
      <>
        <ManagedDiagram
          scene="canvas"
          isActive={false}
          title="Canvas diagram"
          deckId="demo"
        />
        <ManagedDiagram
          scene="presentation"
          isActive
          title="Presented diagram"
          deckId="demo"
        />
      </>,
    );

    fireEvent.keyDown(window, { key: "a" });

    expect(await screen.findAllByLabelText("Mock diagram editor")).toHaveLength(1);
    expect(
      within(screen.getByLabelText("Presented diagram").closest(".diagram-slide")!)
        .getByLabelText("Mock diagram editor"),
    ).toBeInTheDocument();
  });

  it("mode island is absent entirely when no deckId is provided, but the view controls island still renders", () => {
    const { container } = renderSlide(); // no deckId
    expect(container.querySelector(".diagram-slide-mode-island")).toBeNull();
    expect(container.querySelector(".diagram-slide-view-controls")).not.toBeNull();
  });

  it("forwards bound ids raw, unresolved — the host drops what doesn't exist", () => {
    // A binding may name a slide in another deck entirely (P6 cross-deck
    // drill-down), which this deck-local `slides` list can't see, so
    // DiagramSlide no longer filters at all: "ghost" rides along exactly
    // like "s1" and it's the host's job (see CanvasScene.test.ts,
    // PresentationApp.test.tsx) to resolve against the real census and drop
    // what doesn't exist there.
    const svgMarkupWithGhostBinding =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">' +
      '<g data-element-id="a" data-bound-slides="ghost s1"><rect x="10" y="10" width="100" height="50"></rect></g>' +
      "</svg>";
    const startRun = vi.fn();
    const { container } = render(
      <DrilldownContext.Provider value={{ startRun }}>
        <DiagramSlide svgMarkup={svgMarkupWithGhostBinding} slides={detailSlides} />
      </DrilldownContext.Provider>,
    );
    fireEvent.click(container.querySelector('[data-element-id="a"]')!);

    expect(startRun).toHaveBeenCalledWith(["ghost", "s1"]);
  });

  it("starts a run naming a slide absent from this deck's own slides prop", () => {
    // The deck-local prop resolution this replaced would have dropped
    // "foreign" silently; forwarding it raw is what lets a real cross-deck
    // binding reach the host at all.
    const svgMarkupWithForeignBinding =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">' +
      '<g data-element-id="a" data-bound-slides="foreign"><rect x="10" y="10" width="100" height="50"></rect></g>' +
      "</svg>";
    const startRun = vi.fn();
    const { container } = render(
      <DrilldownContext.Provider value={{ startRun }}>
        <DiagramSlide svgMarkup={svgMarkupWithForeignBinding} slides={detailSlides} />
      </DrilldownContext.Provider>,
    );
    fireEvent.click(container.querySelector('[data-element-id="a"]')!);

    expect(startRun).toHaveBeenCalledWith(["foreign"]);
  });

  it("diagram theme toggles locally without touching the document theme", () => {
    const { container } = renderSlide();
    const root = container.querySelector(".diagram-slide")!;
    expect(root.getAttribute("data-diagram-theme")).toBe("dark");

    const toggle = screen.getByRole("button", { name: /^Switch diagram to light/ });
    fireEvent.click(toggle);

    expect(root.getAttribute("data-diagram-theme")).toBe("light");
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it("renders the view-controls island with all four buttons", () => {
    const { container } = renderSlide();
    const controls = container.querySelector(".diagram-slide-view-controls") as HTMLElement;
    expect(controls).not.toBeNull();
    expect(
      within(controls).getByRole("button", { name: "Zoom out" }),
    ).toBeInTheDocument();
    expect(
      within(controls).getByRole("button", { name: "Reset diagram view" }),
    ).toBeInTheDocument();
    expect(
      within(controls).getByRole("button", { name: "Zoom in" }),
    ).toBeInTheDocument();
    expect(
      within(controls).getByRole("button", { name: "Switch diagram to light theme" }),
    ).toBeInTheDocument();
    expect(within(controls).getAllByRole("button")).toHaveLength(4);
  });

  it("reset restores the world transform after a zoom-in click", () => {
    const { container } = renderSlide();
    const world = container.querySelector(".diagram-slide-world") as HTMLElement;
    const initialTransform = world.style.transform;

    // jsdom lays the canvas out at 0x0, so the readout's absolute-zoom
    // percent (fit.scale * view.scale, see fitWorld.test.ts) is degenerate
    // here — that math is unit-tested directly instead. This checks the
    // one thing still observable under jsdom: reset returns the world
    // transform to its initial state after a zoom-in/reset round trip.
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset diagram view" }));
    expect(world.style.transform).toBe(initialTransform);
  });

  // The diagram speaks the canvas scene's wheel vocabulary (canvas/
  // wheelGesture): modified wheel and desktop mouse-wheel notches zoom,
  // precise trackpad scroll gestures pan. Every path stays owned by the
  // diagram so the canvas underneath it does not also respond.
  describe("wheel gestures", () => {
    // The real host is the canvas scene, whose own wheel handler sits on an
    // ancestor in the same React tree — so "the diagram claims this gesture"
    // means exactly "the ancestor's handler does not run". `defaultPrevented`
    // cannot stand in for it: React delegates wheel through a PASSIVE root
    // listener, where preventDefault is a no-op (which is why the canvas
    // shell attaches its own non-passive listener).
    function renderUnderHost() {
      const hostWheel = vi.fn();
      const utils = render(
        <div onWheel={hostWheel}>
          <DiagramSlide svgMarkup={svgMarkup} slides={detailSlides} title="Demo diagram" />
        </div>,
      );
      const canvas = utils.container.querySelector(".diagram-slide-canvas") as HTMLElement;
      const world = utils.container.querySelector(".diagram-slide-world") as HTMLElement;

      return { ...utils, hostWheel, canvas, world };
    }

    function readWorldTransform(world: HTMLElement) {
      const match = world.style.transform.match(
        /translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\((-?[\d.]+)\)/,
      );

      return {
        x: Number(match?.[1]),
        y: Number(match?.[2]),
        scale: Number(match?.[3]),
      };
    }

    it("zooms on a modified pinch wheel and keeps it from the host", () => {
      const { canvas, world, hostWheel } = renderUnderHost();

      fireEvent.wheel(canvas, {
        deltaMode: 0,
        deltaX: 0,
        deltaY: -40,
        ctrlKey: true,
        clientX: 50,
        clientY: 30,
      });

      const after = readWorldTransform(world);
      expect(after.x).toBeLessThan(0);
      expect(after.y).toBeLessThan(0);
      expect(hostWheel).not.toHaveBeenCalled();
    });

    it("zooms on an unmodified desktop mouse-wheel notch", () => {
      const { canvas, world, hostWheel } = renderUnderHost();

      fireEvent.wheel(canvas, {
        deltaMode: 0,
        deltaX: 0,
        deltaY: 120,
        clientX: 50,
        clientY: 30,
      });

      const after = readWorldTransform(world);
      expect(after.x).toBeGreaterThan(0);
      expect(after.y).toBeGreaterThan(0);
      expect(hostWheel).not.toHaveBeenCalled();
    });

    it("pans on precise two-axis trackpad scrolling", () => {
      const { canvas, world, hostWheel } = renderUnderHost();

      fireEvent.wheel(canvas, { deltaMode: 0, deltaX: 12, deltaY: 40 });

      expect(readWorldTransform(world)).toMatchObject({ x: -12, y: -40 });
      expect(hostWheel).not.toHaveBeenCalled();
    });
  });
});
