import { describe, expect, it } from "vitest";
import type { SlideDefinition } from "../slides/types";
import type { DeckLayoutMode } from "./deckLayout";
import { classifyDrag, previewForDrag } from "./dragPreview";

function slide(id: string, x: number, y: number, deckId?: string): SlideDefinition {
  return { id, x, y, width: 960, height: 540, deckId };
}

const freeLayout = (): DeckLayoutMode => "free";

describe("classifyDrag", () => {
  // Row of three routed slides, pitch 1280 apart (tether radius is 1300).
  const slides = [slide("a", 0, 0), slide("b", 1280, 0), slide("c", 2560, 0)];
  const routedSlideIds = ["a", "b", "c"];

  it("reorders when a routed card is pulled within the tether of another", () => {
    const outcome = classifyDrag({
      slides,
      drag: { slideId: "b", position: { x: -200, y: 0 } },
      routedSlideIds,
      framedSlideIds: [],
    });

    expect(outcome.mode).toBe("reorder");
    if (outcome.mode !== "reorder") throw new Error("unreachable");
    expect(outcome.order).toEqual(["b", "a", "c"]);
    expect(outcome.tension).toBeCloseTo(200 / 1300, 5);
  });

  it("orphans a routed card pulled past the tether of every other center", () => {
    const outcome = classifyDrag({
      slides,
      drag: { slideId: "c", position: { x: 10000, y: 10000 } },
      routedSlideIds,
      framedSlideIds: [],
    });

    expect(outcome).toEqual({ mode: "orphaning", tension: 1 });
  });

  it("inserts a framed (unrouted) card dropped within the tether of the chain", () => {
    const withFramed = [...slides, slide("d", 5000, 5000)];
    const outcome = classifyDrag({
      slides: withFramed,
      drag: { slideId: "d", position: { x: 800, y: 0 } },
      routedSlideIds,
      framedSlideIds: ["d"],
    });

    expect(outcome).toEqual({ mode: "inserting", index: 1 });
  });

  it("is free for a card that is neither routed nor framed", () => {
    const withExtra = [...slides, slide("e", 9000, 9000)];
    const outcome = classifyDrag({
      slides: withExtra,
      drag: { slideId: "e", position: { x: 50, y: 50 } },
      routedSlideIds,
      framedSlideIds: [],
    });

    expect(outcome).toEqual({ mode: "free" });
  });

  it("is free when the dragged slide id is not found", () => {
    const outcome = classifyDrag({
      slides,
      drag: { slideId: "ghost", position: { x: 0, y: 0 } },
      routedSlideIds,
      framedSlideIds: [],
    });

    expect(outcome).toEqual({ mode: "free" });
  });
});

describe("previewForDrag", () => {
  const slides = [slide("a", 0, 0), slide("b", 1280, 0), slide("c", 2560, 0)];
  const routedSlideIds = ["a", "b", "c"];

  it("passes committed state through unchanged when nothing is dragging", () => {
    const preview = previewForDrag({
      slides,
      drag: null,
      routedSlideIds,
      framedSlideIds: [],
      layoutModeForSlide: freeLayout,
    });

    expect(preview).toEqual({
      slides,
      chainSlideIds: routedSlideIds,
      tension: 0,
      ghostSlot: null,
      formingSlideId: undefined,
    });
  });

  it("translates every card in a collapsed deck by the dragged card's delta", () => {
    const deckSlides = [slide("f", 0, 0, "deckX"), slide("g", 100, 50, "deckX")];
    const preview = previewForDrag({
      slides: deckSlides,
      drag: { slideId: "f", position: { x: 50, y: 80 } },
      routedSlideIds: ["f"],
      framedSlideIds: [],
      layoutModeForSlide: () => "stack",
    });

    expect(preview.slides).toEqual([
      { ...deckSlides[0], x: 50, y: 80 },
      { ...deckSlides[1], x: 150, y: 130 },
    ]);
    expect(preview.chainSlideIds).toEqual(["f"]);
    expect(preview.tension).toBe(0);
    expect(preview.ghostSlot).toBeNull();
    expect(preview.formingSlideId).toBeUndefined();
  });

  it("re-seats siblings and ghosts the vacated slot on a reorder preview", () => {
    const preview = previewForDrag({
      slides,
      drag: { slideId: "b", position: { x: -200, y: 0 } },
      routedSlideIds,
      framedSlideIds: [],
      layoutModeForSlide: freeLayout,
    });

    expect(preview.chainSlideIds).toEqual(["b", "a", "c"]);
    expect(preview.slides).toEqual([
      { ...slides[0], x: 1280, y: 0 }, // a takes b's old slot
      { ...slides[1], x: -200, y: 0 }, // b tracks the pointer, not its seated slot
      { ...slides[2], x: 2560, y: 0 }, // c unaffected
    ]);
    expect(preview.ghostSlot).toEqual({ x: 0, y: 0, width: 960, height: 540 });
    expect(preview.tension).toBeCloseTo(200 / 1300, 5);
    expect(preview.formingSlideId).toBeUndefined();
  });

  it("drops the orphaned card from the chain and re-seats the survivors", () => {
    const preview = previewForDrag({
      slides,
      drag: { slideId: "c", position: { x: 10000, y: 10000 } },
      routedSlideIds,
      framedSlideIds: [],
      layoutModeForSlide: freeLayout,
    });

    expect(preview.chainSlideIds).toEqual(["a", "b"]);
    expect(preview.slides).toEqual([
      { ...slides[0], x: 0, y: 0 },
      { ...slides[1], x: 1280, y: 0 },
      { ...slides[2], x: 10000, y: 10000 },
    ]);
    expect(preview.tension).toBe(1);
    expect(preview.ghostSlot).toBeNull();
    expect(preview.formingSlideId).toBeUndefined();
  });

  it("splices a framed card into the chain at its insertion index", () => {
    const withFramed = [...slides, slide("d", 5000, 5000)];
    const preview = previewForDrag({
      slides: withFramed,
      drag: { slideId: "d", position: { x: 800, y: 0 } },
      routedSlideIds,
      framedSlideIds: ["d"],
      layoutModeForSlide: freeLayout,
    });

    expect(preview.chainSlideIds).toEqual(["a", "d", "b", "c"]);
    expect(preview.formingSlideId).toBe("d");
    expect(preview.tension).toBe(0);
    expect(preview.ghostSlot).toBeNull();
    // Only the dragged card's position changes; the chain isn't re-seated for an insert.
    expect(preview.slides.find((s) => s.id === "d")).toEqual({
      ...withFramed[3],
      x: 800,
      y: 0,
    });
    expect(preview.slides.find((s) => s.id === "a")).toEqual(slides[0]);
  });

  it("leaves an unrelated free drag as a plain reposition preview", () => {
    const withExtra = [...slides, slide("e", 9000, 9000)];
    const preview = previewForDrag({
      slides: withExtra,
      drag: { slideId: "e", position: { x: 50, y: 50 } },
      routedSlideIds,
      framedSlideIds: [],
      layoutModeForSlide: freeLayout,
    });

    expect(preview.chainSlideIds).toEqual(routedSlideIds);
    expect(preview.slides.find((s) => s.id === "e")).toEqual({
      ...withExtra[3],
      x: 50,
      y: 50,
    });
    expect(preview.tension).toBe(0);
    expect(preview.ghostSlot).toBeNull();
    expect(preview.formingSlideId).toBeUndefined();
  });
});
