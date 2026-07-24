import { describe, expect, it } from "vitest";
import {
  CHAIN_TETHER_RADIUS,
  chainEdges,
  chainInsertionIndex,
  distanceToNearestCenter,
  graphBounds,
  rectBoundaryPoint,
  type ChainNode,
} from "./chainGeometry";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP, DECK_STACK_STRIDE } from "./deckLayout";

function node(slideId: string, x: number, y: number): ChainNode {
  return { slideId, x, y, width: 960, height: 540 };
}

describe("rectBoundaryPoint", () => {
  it("exits through the side toward a horizontal target", () => {
    expect(rectBoundaryPoint(node("a", 0, 0), { x: 2000, y: 270 })).toEqual({ x: 960, y: 270 });
  });

  it("exits through the top or bottom toward a vertical target", () => {
    expect(rectBoundaryPoint(node("a", 0, 0), { x: 480, y: 2000 })).toEqual({ x: 480, y: 540 });
  });

  it("returns the center when the target sits on it", () => {
    expect(rectBoundaryPoint(node("a", 0, 0), { x: 480, y: 270 })).toEqual({ x: 480, y: 270 });
  });
});

describe("chainEdges", () => {
  it("links consecutive nodes boundary to boundary along the center line", () => {
    const edges = chainEdges({ nodes: [node("a", 0, 0), node("b", 1200, 120)] });

    expect(edges).toHaveLength(1);
    expect(edges[0]).toMatchObject({ fromSlideId: "a", toSlideId: "b" });
    // Centers (480,270)->(1680,390): dx 1200, dy 120; a exits its right edge.
    expect(edges[0].x1).toBe(960);
    expect(edges[0].y1).toBe(318);
    expect(edges[0].x2).toBe(1200);
    expect(edges[0].y2).toBe(342);
  });

  it("falls back to the center segment when rects overlap", () => {
    const edges = chainEdges({ nodes: [node("a", 0, 0), node("b", 100, 0)] });

    expect(edges[0].x1).toBe(480);
    expect(edges[0].x2).toBe(580);
  });

  it("builds one edge per consecutive pair, in order", () => {
    const edges = chainEdges({ nodes: [node("a", 0, 0), node("b", 1200, 0), node("c", 2400, 0)] });

    expect(edges.map((edge) => `${edge.fromSlideId}->${edge.toSlideId}`)).toEqual([
      "a->b",
      "b->c",
    ]);
  });
});

describe("chainInsertionIndex", () => {
  const centers = [
    { x: 480, y: 270 },
    { x: 1680, y: 390 },
    { x: 2880, y: 270 },
  ];

  it("splices before, between, and after by x order", () => {
    expect(chainInsertionIndex({ centers, position: { x: 0, y: 0 } })).toBe(0);
    expect(chainInsertionIndex({ centers, position: { x: 1000, y: 0 } })).toBe(1);
    expect(chainInsertionIndex({ centers, position: { x: 9000, y: 0 } })).toBe(3);
  });

  it("breaks x ties by y", () => {
    expect(chainInsertionIndex({ centers, position: { x: 1680, y: 100 } })).toBe(1);
    expect(chainInsertionIndex({ centers, position: { x: 1680, y: 500 } })).toBe(2);
  });
});

describe("distanceToNearestCenter", () => {
  it("measures to the nearest center and is Infinite for none", () => {
    expect(
      distanceToNearestCenter({
        centers: [{ x: 0, y: 0 }, { x: 100, y: 0 }],
        position: { x: 130, y: 40 },
      }),
    ).toBe(50);
    expect(distanceToNearestCenter({ centers: [], position: { x: 0, y: 0 } })).toBe(
      Number.POSITIVE_INFINITY,
    );
  });

  it("exports a tether a hair over the deck row pitch, comfortably under the stack stride", () => {
    const rowPitch = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;

    expect(rowPitch).toBeLessThan(CHAIN_TETHER_RADIUS);
    expect(CHAIN_TETHER_RADIUS).toBeLessThan(DECK_STACK_STRIDE);
    expect(CHAIN_TETHER_RADIUS).toBe(1300);
  });
});

describe("graphBounds", () => {
  it("wraps rects with a margin and is null for none", () => {
    expect(graphBounds([{ x: 0, y: 0, width: 960, height: 540 }], 100)).toEqual({
      x: -100,
      y: -100,
      width: 1160,
      height: 740,
    });
    expect(graphBounds([], 100)).toBeNull();
  });
});
