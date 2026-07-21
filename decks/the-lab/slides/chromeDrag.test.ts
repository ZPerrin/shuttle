import { describe, expect, it } from "vitest";
import { resolveDrop, type PaneSize, type RailGeometry } from "./chromeDrag";

const pane: PaneSize = { width: 400, height: 300 };
const thresholds = { edgeSnapPx: 40, joinGapPx: 20 };

function rect(x: number, y: number, width: number, height: number) {
  return { x, y, width, height };
}

describe("resolveDrop", () => {
  it("snaps back home when the point isn't near any pane edge", () => {
    expect(resolveDrop({ x: 200, y: 150 }, pane, [], thresholds)).toEqual({ kind: "none" });
  });

  it("docks on the nearest edge when no rail is near enough to join", () => {
    expect(resolveDrop({ x: 120, y: 5 }, pane, [], thresholds)).toEqual({
      kind: "dock",
      edge: "top",
      offset: 0.3,
    });
  });

  it("clamps the dock offset to [0, 1]", () => {
    // Past the top edge on both axes; top must be the nearest edge (most
    // negative distance) for its own along-edge offset to be exercised.
    expect(resolveDrop({ x: -50, y: -100 }, pane, [], thresholds)).toEqual({
      kind: "dock",
      edge: "top",
      offset: 0,
    });
    expect(resolveDrop({ x: 450, y: -100 }, pane, [], thresholds)).toEqual({
      kind: "dock",
      edge: "top",
      offset: 1,
    });
  });

  it("picks the along-edge fraction for side edges using the perpendicular dimension", () => {
    // left edge: offset runs top->bottom, i.e. y / height
    expect(resolveDrop({ x: 5, y: 90 }, pane, [], thresholds)).toEqual({
      kind: "dock",
      edge: "left",
      offset: 0.3,
    });
  });

  it("picks the nearer edge at a corner", () => {
    // (10, 5) is 5px from top, 10px from left -> top wins
    expect(resolveDrop({ x: 10, y: 5 }, pane, [], thresholds)).toEqual({
      kind: "dock",
      edge: "top",
      offset: 0.025,
    });
    // (5, 10) is 5px from left, 10px from top -> left wins
    expect(resolveDrop({ x: 5, y: 10 }, pane, [], thresholds)).toEqual({
      kind: "dock",
      edge: "left",
      offset: 10 / 300,
    });
  });

  it("breaks an exact edge-distance tie in favor of top, then bottom, then left, then right", () => {
    // Square pane so a point can be equidistant from top and left.
    const square: PaneSize = { width: 200, height: 200 };
    expect(resolveDrop({ x: 20, y: 20 }, square, [], thresholds).kind).toBe("dock");
    expect((resolveDrop({ x: 20, y: 20 }, square, [], thresholds) as { edge: string }).edge).toBe("top");
  });

  it("joins a rail on the winning edge when the point falls within its expanded rect", () => {
    const rails: RailGeometry[] = [
      {
        id: "bottom-bank",
        edge: "bottom",
        rect: rect(100, 280, 150, 20),
        itemRects: [rect(100, 280, 50, 20), rect(150, 280, 50, 20), rect(200, 280, 50, 20)],
      },
    ];

    expect(resolveDrop({ x: 160, y: 295 }, pane, rails, thresholds)).toEqual({
      kind: "join",
      railId: "bottom-bank",
      index: 1,
    });
  });

  it("joins via the expanded gap even when the point is just outside the rail's own rect", () => {
    const rails: RailGeometry[] = [
      {
        id: "bottom-bank",
        edge: "bottom",
        rect: rect(100, 280, 150, 20),
        itemRects: [rect(100, 280, 150, 20)],
      },
    ];

    // 5px below the rail's bottom edge (rect bottom is at y=300), within the
    // 20px join gap but outside the rail's own unexpanded rect.
    expect(resolveDrop({ x: 200, y: 305 }, pane, rails, thresholds)).toEqual({
      kind: "join",
      railId: "bottom-bank",
      index: 1,
    });
  });

  it("docks instead of joining when the point is outside the expanded gap", () => {
    const rails: RailGeometry[] = [
      {
        id: "bottom-bank",
        edge: "bottom",
        rect: rect(100, 285, 150, 15),
        itemRects: [rect(100, 285, 150, 15)],
      },
    ];

    // Near the bottom edge (within edgeSnapPx) but far from the rail (beyond joinGapPx).
    expect(resolveDrop({ x: 350, y: 275 }, pane, rails, thresholds)).toEqual({
      kind: "dock",
      edge: "bottom",
      offset: 0.875,
    });
  });

  it("ignores rails on a losing edge even if the point is within their expanded rect", () => {
    const rails: RailGeometry[] = [
      {
        id: "left-strip",
        edge: "left",
        rect: rect(0, 50, 20, 200),
        itemRects: [rect(0, 50, 20, 200)],
      },
    ];

    // Closest to the top edge, not left, so the left rail must not be considered.
    expect(resolveDrop({ x: 10, y: 5 }, pane, rails, thresholds)).toEqual({
      kind: "dock",
      edge: "top",
      offset: 0.025,
    });
  });

  it("picks insertion index before the first item", () => {
    const rails: RailGeometry[] = [
      {
        id: "left-strip",
        edge: "left",
        rect: rect(0, 50, 20, 150),
        itemRects: [rect(0, 100, 20, 50), rect(0, 150, 20, 50)],
      },
    ];

    expect(resolveDrop({ x: 5, y: 60 }, pane, rails, thresholds)).toEqual({
      kind: "join",
      railId: "left-strip",
      index: 0,
    });
  });

  it("picks insertion index after the last item", () => {
    const rails: RailGeometry[] = [
      {
        id: "left-strip",
        edge: "left",
        rect: rect(0, 50, 20, 150),
        itemRects: [rect(0, 100, 20, 50), rect(0, 150, 20, 50)],
      },
    ];

    expect(resolveDrop({ x: 5, y: 195 }, pane, rails, thresholds)).toEqual({
      kind: "join",
      railId: "left-strip",
      index: 2,
    });
  });

  it("picks the nearest rail when two rails on the same edge both qualify for join", () => {
    const rails: RailGeometry[] = [
      {
        id: "near",
        edge: "bottom",
        rect: rect(0, 280, 60, 20),
        itemRects: [rect(0, 280, 60, 20)],
      },
      {
        id: "far",
        edge: "bottom",
        rect: rect(300, 280, 60, 20),
        itemRects: [rect(300, 280, 60, 20)],
      },
    ];

    // 65px from "near"'s rect (within its 20px+45px slack via a wide joinGapPx),
    // closer to "near" than to "far".
    const wideGap = { edgeSnapPx: 40, joinGapPx: 100 };
    expect(resolveDrop({ x: 90, y: 290 }, pane, rails, wideGap)).toEqual({
      kind: "join",
      railId: "near",
      index: 1,
    });
  });

  it("returns none when nothing (edges or rails) is within threshold and point is dead center", () => {
    const rails: RailGeometry[] = [
      {
        id: "bottom-bank",
        edge: "bottom",
        rect: rect(100, 280, 150, 20),
        itemRects: [rect(100, 280, 150, 20)],
      },
    ];
    expect(resolveDrop({ x: 200, y: 150 }, pane, rails, thresholds)).toEqual({ kind: "none" });
  });

  it("handles an empty rails list on every edge without joining", () => {
    expect(resolveDrop({ x: 200, y: 295 }, pane, [], thresholds).kind).toBe("dock");
    expect(resolveDrop({ x: 200, y: 5 }, pane, [], thresholds).kind).toBe("dock");
    expect(resolveDrop({ x: 5, y: 150 }, pane, [], thresholds).kind).toBe("dock");
    expect(resolveDrop({ x: 395, y: 150 }, pane, [], thresholds).kind).toBe("dock");
  });
});
