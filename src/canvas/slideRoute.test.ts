import { describe, expect, it } from "vitest";
import type { SlideDefinition } from "../slides/types";
import {
  appendFrameToRoute,
  insertFrameInRoute,
  moveFrameInRoute,
  previewDeckOrder,
  removeFrameFromRoute,
  reseatSlidesForOrder,
  routeIndexAfterRemoval,
  routeSlotsForSlides,
} from "./slideRoute";

describe("route order operations", () => {
  const route = ["a-frame-001", "b-frame-001", "c-frame-001"];

  it("appends a frame to a route without duplicating an existing frame id", () => {
    expect(appendFrameToRoute(["origin-frame-001"], "origin-frame-002")).toEqual([
      "origin-frame-001",
      "origin-frame-002",
    ]);
    expect(appendFrameToRoute(["origin-frame-001"], "origin-frame-001")).toEqual([
      "origin-frame-001",
    ]);
  });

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
