import { describe, expect, it } from "vitest";
import type { SlideDefinition } from "../slides/types";
import {
  appendFrameToRoute,
  arrangeSlidesAsDeckRow,
  arrangeSlidesAsDeckRows,
  arrangeSlidesAsDeckStack,
  arrangeSlidesAsDeckStacks,
  arrangeDeckGroupAsRow,
  arrangeDeckGroupAsStack,
  viewportTargetForSlideFrame,
  viewportTargetForSlides,
  CANVAS_SLIDE_SIZE,
  carouselSlideIdsFromLead,
  createSlideAtAttention,
  DECK_ROW_GAP,
  frameViewportForSlide,
  insertFrameInRoute,
  moveFrameInRoute,
  parseCanvasAddress,
  previewDeckOrder,
  removeFrameFromRoute,
  reseatSlidesForOrder,
  routeIndexAfterRemoval,
  routeSlotsForSlides,
  slideAtScreenPoint,
  screenPointToCanvasPoint,
  viewportForSlideAtScale,
} from "./canvasUtils";

const originSlide: SlideDefinition = {
  id: "origin",
  x: 0,
  y: 0,
  width: 960,
  height: 540,
};

describe("canvasUtils", () => {
  it("converts a screen attention point into canvas coordinates", () => {
    expect(
      screenPointToCanvasPoint({
        viewport: { x: -100, y: 50, scale: 2 },
        point: { x: 500, y: 300 },
      }),
    ).toEqual({ x: 300, y: 125 });
  });

  it("creates an empty slide centered at the attention point with a generated id", () => {
    const result = createSlideAtAttention({
      viewport: { x: -100, y: 50, scale: 2 },
      attentionPoint: { x: 500, y: 300 },
    });

    expect(result.slide.id).toMatch(/^slide-[0-9a-f]{8}-[0-9a-f-]{27}$/);
    expect(result.slide).not.toHaveProperty("kind");
    expect(result.slide).toMatchObject({
      x: -180,
      y: -145,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
    });
    expect(result.slide.content).toBeUndefined();
    expect(result.viewportTarget).toEqual({
      id: result.slide.id,
      x: 300,
      y: 125,
      scale: 0.9,
    });

    const second = createSlideAtAttention({
      viewport: { x: -100, y: 50, scale: 2 },
      attentionPoint: { x: 500, y: 300 },
    });

    expect(second.slide.id).not.toBe(result.slide.id);
  });

  it("frames the current viewport for a slide", () => {
    const frame = frameViewportForSlide({
      slide: originSlide,
      viewport: { x: -320, y: -100, scale: 0.8 },
      viewportSize: { width: 1280, height: 720 },
      frameNumber: 2,
    });

    expect(frame).toEqual({
      id: "origin-frame-002",
      slideId: "origin",
      label: "Origin frame 002",
      target: {
        id: "origin-frame-002",
        x: 1200,
        y: 575,
        scale: 0.8,
      },
    });
  });

  it("creates a viewport target that fits a slide inside the viewport", () => {
    expect(
      viewportTargetForSlideFrame({
        slide: originSlide,
        viewportSize: { width: 1200, height: 800 },
        padding: 32,
      }),
    ).toEqual({
      id: "origin-frame",
      x: 480,
      y: 270,
      scale: 1.1833,
    });
  });

  it("creates a viewport centered on a slide at a requested scale", () => {
    expect(
      viewportForSlideAtScale({
        slide: originSlide,
        viewportSize: { width: 1024, height: 768 },
        scale: 0.5,
      }),
    ).toEqual({
      x: 272,
      y: 249,
      scale: 0.5,
    });
  });

  it("finds a slide under a screen point", () => {
    const annotationSlide: SlideDefinition = {
      id: "annotation",
      x: 1200,
      y: 120,
      width: 720,
      height: 420,
    };

    expect(
      slideAtScreenPoint({
        slides: [originSlide, annotationSlide],
        viewport: { x: -100, y: -40, scale: 0.5 },
        point: { x: 560, y: 120 },
      })?.id,
    ).toBe("annotation");
  });

  it("appends a frame to a route without duplicating an existing frame id", () => {
    expect(appendFrameToRoute(["origin-frame-001"], "origin-frame-002")).toEqual([
      "origin-frame-001",
      "origin-frame-002",
    ]);
    expect(appendFrameToRoute(["origin-frame-001"], "origin-frame-001")).toEqual([
      "origin-frame-001",
    ]);
  });

  it("stacks slides as canonical widescreen deck cards with visible offsets", () => {
    const stackedSlides = arrangeSlidesAsDeckStack({
      slides: [
        originSlide,
        {
          id: "annotation",
          x: 1200,
          y: 80,
          width: 720,
          height: 420,
        },
      ],
      anchor: { x: 100, y: 200 },
    });

    expect(stackedSlides.map(({ id, x, y, width, height }) => ({ id, x, y, width, height }))).toEqual([
      { id: "origin", x: 100, y: 200, width: 960, height: 540 },
      { id: "annotation", x: 128, y: 222, width: 960, height: 540 },
    ]);
  });

  it("can stack slides with the focused slide projected as the top card", () => {
    const slides: SlideDefinition[] = [
      originSlide,
      { ...originSlide, id: "annotation" },
      { ...originSlide, id: "media" },
    ];
    const stackedSlides = arrangeSlidesAsDeckStack({
      slides,
      anchor: { x: 100, y: 200 },
      leadSlideId: "media",
    });

    expect(stackedSlides.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: "origin", x: 128, y: 222 },
      { id: "annotation", x: 156, y: 244 },
      { id: "media", x: 100, y: 200 },
    ]);
    expect(carouselSlideIdsFromLead(slides, "media")).toEqual([
      "media",
      "origin",
      "annotation",
    ]);
  });

  it("unstacks slides into a horizontal deck row with canonical slide sizing", () => {
    const unstackedSlides = arrangeSlidesAsDeckRow({
      slides: [originSlide, { ...originSlide, id: "data" }],
      origin: { x: -480, y: -270 },
    });

    expect(unstackedSlides.map(({ id, x, y, width, height }) => ({ id, x, y, width, height }))).toEqual([
      { id: "origin", x: -480, y: -270, width: 960, height: 540 },
      { id: "data", x: 800, y: -270, width: 960, height: 540 },
    ]);
    expect(DECK_ROW_GAP).toBe(CANVAS_SLIDE_SIZE.width / 3);
  });

  it("keeps composed decks in independent stacks and expansion lanes", () => {
    const slides: SlideDefinition[] = [
      { ...originSlide, id: "a-1", deckId: "a" },
      { ...originSlide, id: "a-2", deckId: "a" },
      { ...originSlide, id: "b-1", deckId: "b" },
      { ...originSlide, id: "b-2", deckId: "b" },
    ];
    const stacks = arrangeSlidesAsDeckStacks({ slides, leadSlideId: "a-2" });

    expect(stacks.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: "a-1", x: 28, y: 22 },
      { id: "a-2", x: 0, y: 0 },
      { id: "b-1", x: 0, y: 1500 },
      { id: "b-2", x: 28, y: 1522 },
    ]);

    const rows = arrangeSlidesAsDeckRows({ slides: stacks });

    expect(rows.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: "a-1", x: 0, y: 0 },
      { id: "a-2", x: 1280, y: 0 },
      { id: "b-1", x: 0, y: 860 },
      { id: "b-2", x: 1280, y: 860 },
    ]);

    const onlyBExpanded = arrangeDeckGroupAsRow({ slides: stacks, deckId: "b" });

    expect(onlyBExpanded.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: "a-1", x: 28, y: 22 },
      { id: "a-2", x: 0, y: 0 },
      { id: "b-1", x: 0, y: 1500 },
      { id: "b-2", x: 1280, y: 1500 },
    ]);

    const bCollapsedAgain = arrangeDeckGroupAsStack({
      slides: onlyBExpanded,
      deckId: "b",
      leadSlideId: "b-2",
    });

    expect(bCollapsedAgain.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: "a-1", x: 28, y: 22 },
      { id: "a-2", x: 0, y: 0 },
      { id: "b-1", x: 28, y: 1522 },
      { id: "b-2", x: 0, y: 1500 },
    ]);

    const bExpandedInRouteOrder = arrangeDeckGroupAsRow({
      slides: bCollapsedAgain,
      deckId: "b",
      orderedSlideIds: ["b-1", "b-2"],
    });

    expect(bExpandedInRouteOrder.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: "a-1", x: 28, y: 22 },
      { id: "a-2", x: 0, y: 0 },
      { id: "b-1", x: 0, y: 1500 },
      { id: "b-2", x: 1280, y: 1500 },
    ]);
  });

  it("creates an overview viewport target for a laid out slide collection", () => {
    expect(
      viewportTargetForSlides({
        slides: [
          { ...originSlide, x: 0, y: 0 },
          { ...originSlide, id: "data", x: 1056, y: 0 },
        ],
        viewportSize: { width: 1280, height: 720 },
        padding: 64,
        id: "deck-row",
      }),
    ).toEqual({
      id: "deck-row",
      x: 1008,
      y: 270,
      scale: 0.5714,
    });
  });

  it("parses a URL-oriented canvas address", () => {
    expect(
      parseCanvasAddress(
        "?presentation=self-demo&slide=origin&frame=origin-frame-002&view=presentation&layout=stack&x=-120&y=84&scale=0.85",
      ),
    ).toEqual({
      presentationId: "self-demo",
      slideId: "origin",
      frameId: "origin-frame-002",
      viewMode: "presentation",
      deckLayoutMode: "stack",
      x: -120,
      y: 84,
      scale: 0.85,
    });
  });

  it("leaves scale undefined when an address omits scale", () => {
    expect(parseCanvasAddress("slide=origin")).toEqual({
      presentationId: undefined,
      slideId: "origin",
      frameId: undefined,
      viewMode: undefined,
      deckLayoutMode: undefined,
      x: undefined,
      y: undefined,
      scale: undefined,
    });
  });
});

describe("route order operations", () => {
  const route = ["a-frame-001", "b-frame-001", "c-frame-001"];

  it("moves a stop later by swapping with its next neighbor", () => {
    expect(moveFrameInRoute(route, "a-frame-001", 1)).toEqual([
      "b-frame-001",
      "a-frame-001",
      "c-frame-001",
    ]);
  });

  it("moves a stop earlier by swapping with its previous neighbor", () => {
    expect(moveFrameInRoute(route, "c-frame-001", -1)).toEqual([
      "a-frame-001",
      "c-frame-001",
      "b-frame-001",
    ]);
  });

  it("returns the same array when a move would leave the route bounds", () => {
    expect(moveFrameInRoute(route, "a-frame-001", -1)).toBe(route);
    expect(moveFrameInRoute(route, "c-frame-001", 1)).toBe(route);
  });

  it("returns the same array when the moved id is not in the route", () => {
    expect(moveFrameInRoute(route, "ghost", 1)).toBe(route);
  });

  it("removes a stop from the route", () => {
    expect(removeFrameFromRoute(route, "b-frame-001")).toEqual([
      "a-frame-001",
      "c-frame-001",
    ]);
  });

  it("returns the same array when the removed id is not in the route", () => {
    expect(removeFrameFromRoute(route, "ghost")).toBe(route);
  });
});

describe("slot geometry", () => {
  function slotSlide(id: string, x: number, y: number): SlideDefinition {
    return { id, x, y, width: 960, height: 540 };
  }

  const slides = [slotSlide("a", 0, 0), slotSlide("b", 1200, 120), slotSlide("c", 2400, 0)];

  it("orders slots by the route and skips unknown slides", () => {
    expect(routeSlotsForSlides({ slides, routeSlideIds: ["c", "ghost", "a"] })).toEqual([
      { slideId: "c", x: 2400, y: 0 },
      { slideId: "a", x: 0, y: 0 },
    ]);
  });

  it("previews the order by x with the dragged slide at its live position", () => {
    const slots = routeSlotsForSlides({ slides, routeSlideIds: ["a", "b", "c"] });

    expect(
      previewDeckOrder({ slots, draggedSlideId: "c", dragPosition: { x: -50, y: 0 } }),
    ).toEqual(["c", "a", "b"]);
    expect(
      previewDeckOrder({ slots, draggedSlideId: "a", dragPosition: { x: 1300, y: 0 } }),
    ).toEqual(["b", "a", "c"]);
    expect(
      previewDeckOrder({ slots, draggedSlideId: "a", dragPosition: { x: 9000, y: 0 } }),
    ).toEqual(["b", "c", "a"]);
  });

  it("keeps the order when the dragged slide is not routed", () => {
    const slots = routeSlotsForSlides({ slides, routeSlideIds: ["a", "b"] });

    expect(
      previewDeckOrder({ slots, draggedSlideId: "c", dragPosition: { x: -50, y: 0 } }),
    ).toEqual(["a", "b"]);
  });

  it("re-seats routed slides onto their order's slots and leaves the rest alone", () => {
    const slots = routeSlotsForSlides({ slides, routeSlideIds: ["a", "b"] });
    const reseated = reseatSlidesForOrder({ slides, slots, orderedSlideIds: ["b", "a"] });

    expect(reseated.map((slide) => slide.id)).toEqual(["a", "b", "c"]);
    expect(reseated[0]).toMatchObject({ id: "a", x: 1200, y: 120 });
    expect(reseated[1]).toMatchObject({ id: "b", x: 0, y: 0 });
    // Unrouted slide keeps its identity, not just its values.
    expect(reseated[2]).toBe(slides[2]);
  });

  it("returns already-seated slides by reference", () => {
    const slots = routeSlotsForSlides({ slides, routeSlideIds: ["a", "b"] });
    const reseated = reseatSlidesForOrder({ slides, slots, orderedSlideIds: ["a", "b"] });

    expect(reseated[0]).toBe(slides[0]);
    expect(reseated[1]).toBe(slides[1]);
  });
});

describe("insertFrameInRoute", () => {
  const route = ["a-frame-001", "b-frame-001"];

  it("splices at the ends and in the middle", () => {
    expect(insertFrameInRoute(route, "x-frame-001", 0)).toEqual([
      "x-frame-001",
      "a-frame-001",
      "b-frame-001",
    ]);
    expect(insertFrameInRoute(route, "x-frame-001", 1)).toEqual([
      "a-frame-001",
      "x-frame-001",
      "b-frame-001",
    ]);
    expect(insertFrameInRoute(route, "x-frame-001", 2)).toEqual([
      "a-frame-001",
      "b-frame-001",
      "x-frame-001",
    ]);
  });

  it("clamps out-of-range indices", () => {
    expect(insertFrameInRoute(route, "x-frame-001", -5)[0]).toBe("x-frame-001");
    expect(insertFrameInRoute(route, "x-frame-001", 99)[2]).toBe("x-frame-001");
  });

  it("returns the same array when the id is already routed", () => {
    expect(insertFrameInRoute(route, "a-frame-001", 1)).toBe(route);
  });
});

describe("routeIndexAfterRemoval", () => {
  it("keeps, shifts, or clamps the active index", () => {
    expect(routeIndexAfterRemoval(3, 1, 4)).toBe(1);
    expect(routeIndexAfterRemoval(0, 2, 4)).toBe(1);
    expect(routeIndexAfterRemoval(2, 2, 4)).toBe(2);
    expect(routeIndexAfterRemoval(3, 3, 3)).toBe(2);
    expect(routeIndexAfterRemoval(0, 0, 0)).toBe(0);
  });
});
