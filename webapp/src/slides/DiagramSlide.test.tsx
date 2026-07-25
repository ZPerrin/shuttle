import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DiagramSlide } from "./DiagramSlide";
import { DrilldownContext } from "./drilldownContext";
import type { SlideDefinition } from "./types";

const svgMarkup =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">' +
  '<g data-element-id="a" data-bound-slides="s1 s2"><rect x="10" y="10" width="100" height="50"></rect></g>' +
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

describe("DiagramSlide", () => {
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
  // wheelGesture): a pinch arrives as ctrl+wheel and zooms, everything else
  // is a scroll and pans. What differs is ownership — a card-sized diagram
  // must not swallow a scroll that was meant for the canvas underneath it.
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

    it("claims a pinch and zooms in, even sitting at fit scale", () => {
      const { canvas, world, hostWheel } = renderUnderHost();

      // At fit scale a pinch is the only way into the diagram, so it claims
      // one even with nowhere to pan.
      fireEvent.wheel(canvas, { deltaY: -40, ctrlKey: true });
      expect(hostWheel).not.toHaveBeenCalled();

      // jsdom lays the canvas out at 0x0, so `fit.scale` — and with it the
      // world's rendered scale() — is degenerate whatever `view.scale` does
      // (the zoom math itself is unit-tested in fitWorld.test.ts). Prove the
      // pinch zoomed IN by its consequence: the diagram only claims a scroll
      // once it is past fit, and now it does, translating as it pans.
      const zoomed = world.style.transform;
      fireEvent.wheel(canvas, { deltaY: 120 });

      expect(hostWheel).not.toHaveBeenCalled();
      expect(world.style.transform).not.toBe(zoomed);
    });

    it("lets a scroll through to the host while sitting at fit", () => {
      const { canvas, world, hostWheel } = renderUnderHost();
      const before = world.style.transform;

      fireEvent.wheel(canvas, { deltaY: 120 });

      // A two-finger scroll across the canvas must not snag on every diagram
      // card it crosses.
      expect(world.style.transform).toBe(before);
      expect(hostWheel).toHaveBeenCalledTimes(1);
    });

    it("claims a scroll and pans once zoomed past fit", () => {
      const { canvas, world, hostWheel } = renderUnderHost();

      fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
      const zoomed = world.style.transform;

      fireEvent.wheel(canvas, { deltaY: 120 });

      expect(world.style.transform).not.toBe(zoomed);
      expect(hostWheel).not.toHaveBeenCalled();
    });
  });
});
