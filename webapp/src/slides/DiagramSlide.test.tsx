import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DiagramSlide } from "./DiagramSlide";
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

describe("DiagramSlide", () => {
  it("renders the SVG inline with its bound groups", () => {
    const { container } = renderSlide();
    expect(container.querySelector('[data-bound-slides="s1 s2"]')).not.toBeNull();
  });

  it("opens the drill-down modal on a bound group click, at the first bound slide", () => {
    const { container } = renderSlide();
    fireEvent.click(container.querySelector('[data-element-id="a"]')!);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Detail one")).toBeInTheDocument();
  });

  it("ignores clicks on unbound groups", () => {
    const { container } = renderSlide();
    fireEvent.click(container.querySelector('[data-element-id="b"]')!);

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("pages forward and pops back to the diagram at the end of the run", () => {
    const { container } = renderSlide();
    fireEvent.click(container.querySelector('[data-element-id="a"]')!);

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByText("Detail two")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("captures Space and keeps it from reaching a presentation-style bubble listener on window", () => {
    const { container } = renderSlide();
    fireEvent.click(container.querySelector('[data-element-id="a"]')!);

    // Stand-in for PresentationApp's window keydown listener, which is a
    // plain (bubble-phase) listener on window — the same node the modal's
    // capture-phase listener is on. Dispatching on a descendant (not window
    // itself) exercises the real capture-then-bubble path so stopPropagation
    // during capture actually pre-empts this later bubble-phase call.
    const presentationKeymapSpy = vi.fn();
    window.addEventListener("keydown", presentationKeymapSpy);
    try {
      fireEvent.keyDown(document.body, { key: " " });

      expect(screen.getByText("Detail two")).toBeInTheDocument();
      expect(presentationKeymapSpy).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("keydown", presentationKeymapSpy);
    }
  });

  it("pops back to the diagram when paging backward from the first slide", () => {
    const { container } = renderSlide();
    fireEvent.click(container.querySelector('[data-element-id="a"]')!);

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes on Escape", () => {
    const { container } = renderSlide();
    fireEvent.click(container.querySelector('[data-element-id="a"]')!);
    fireEvent.keyDown(window, { key: "Escape" });

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("yields keys to a text-entry target inside the drilled-down slide", () => {
    const slidesWithInput: SlideDefinition[] = [
      {
        id: "s1",
        x: 0,
        y: 0,
        width: 400,
        height: 300,
        content: (
          <p>
            Detail one
            <input aria-label="notes" />
          </p>
        ),
      },
      { id: "s2", x: 0, y: 0, width: 400, height: 300, content: <p>Detail two</p> },
    ];
    const svgMarkupTwoSlides =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">' +
      '<g data-element-id="a" data-bound-slides="s1 s2"><rect x="10" y="10" width="100" height="50"></rect></g>' +
      "</svg>";
    const { container } = render(
      <DiagramSlide svgMarkup={svgMarkupTwoSlides} slides={slidesWithInput} title="Demo diagram" />,
    );
    fireEvent.click(container.querySelector('[data-element-id="a"]')!);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Detail one")).toBeInTheDocument();

    const input = screen.getByLabelText("notes");

    fireEvent.keyDown(input, { key: "ArrowRight" });
    expect(screen.getByText("Detail one")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens the drill-down from a full pointer sequence (real clicks are preceded by pointerdown)", () => {
    const { container } = renderSlide();
    const group = container.querySelector('[data-element-id="a"]')!;

    // A real mouse click is pointerdown → pointerup → click on the same target.
    fireEvent.pointerDown(group, { pointerId: 1 });
    fireEvent.pointerUp(group, { pointerId: 1 });
    fireEvent.click(group);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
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
    const { container } = render(
      <div onClick={spy}>
        <DiagramSlide svgMarkup={svgMarkup} slides={detailSlides} title="Demo diagram" />
      </div>,
    );

    fireEvent.click(container.querySelector(".diagram-slide-world")!);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(container.querySelector('[data-element-id="a"]')!);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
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

  it("drops bound slide ids that don't resolve to a slide", () => {
    const svgMarkupWithGhostBinding =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">' +
      '<g data-element-id="a" data-bound-slides="ghost s1"><rect x="10" y="10" width="100" height="50"></rect></g>' +
      "</svg>";
    const { container } = render(
      <DiagramSlide svgMarkup={svgMarkupWithGhostBinding} slides={detailSlides} />,
    );
    fireEvent.click(container.querySelector('[data-element-id="a"]')!);

    expect(screen.getByText("Detail one")).toBeInTheDocument();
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
});
