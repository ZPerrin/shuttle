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
        rect: rect(0, 100, 20, 100),
        itemRects: [rect(0, 100, 20, 50), rect(0, 150, 20, 50)],
      },
    ];

    // 10px above the first item's top (within the 20px join gap), before its
    // midpoint (y=125) — index 0.
    expect(resolveDrop({ x: 5, y: 90 }, pane, rails, thresholds)).toEqual({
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

  it("keeps the gap between a floated run and a far-drifted item dockable", () => {
    // The bottom bank's cluster rides to the far end (margin auto), so its union
    // rect spans nearly the whole edge with a wide gap in the middle. A point in
    // that gap must reach the edge for a DOCK, not be swallowed by the union.
    const widePane: PaneSize = { width: 500, height: 300 };
    const rails: RailGeometry[] = [
      {
        id: "bottom-bank",
        edge: "bottom",
        rect: rect(0, 280, 460, 20), // the union — spans the run and the far item
        itemRects: [rect(0, 280, 100, 20), rect(100, 280, 100, 20), rect(400, 280, 60, 20)],
      },
    ];

    // Mid-gap (x ~300): 100px from the run's right edge and 100px from the far
    // item's left edge — beyond the 20px join gap on both, so it docks.
    expect(resolveDrop({ x: 300, y: 295 }, widePane, rails, thresholds)).toEqual({
      kind: "dock",
      edge: "bottom",
      offset: 300 / 500,
    });
  });

  it("joins near the run of a far-cluster rail, inserting before the far item", () => {
    const widePane: PaneSize = { width: 500, height: 300 };
    const rails: RailGeometry[] = [
      {
        id: "bottom-bank",
        edge: "bottom",
        rect: rect(0, 280, 460, 20),
        itemRects: [rect(0, 280, 100, 20), rect(100, 280, 100, 20), rect(400, 280, 60, 20)],
      },
    ];

    // Over the second run item (x 180): its midpoint is 150, the far item's is
    // 430, so the point lands at index 2 — between the run and the far item.
    expect(resolveDrop({ x: 180, y: 295 }, widePane, rails, thresholds)).toEqual({
      kind: "join",
      railId: "bottom-bank",
      index: 2,
    });
  });

  it("joins near the far-drifted item, mapping the gap to the index between run and it", () => {
    const widePane: PaneSize = { width: 500, height: 300 };
    const rails: RailGeometry[] = [
      {
        id: "bottom-bank",
        edge: "bottom",
        rect: rect(0, 280, 460, 20),
        itemRects: [rect(0, 280, 100, 20), rect(100, 280, 100, 20), rect(400, 280, 60, 20)],
      },
    ];

    // Just left of the far item (x 410, within 20px of its x=400 edge): still
    // before its midpoint (430), so index 2 — the gap between the run and it.
    expect(resolveDrop({ x: 410, y: 295 }, widePane, rails, thresholds)).toEqual({
      kind: "join",
      railId: "bottom-bank",
      index: 2,
    });
  });

  it("breaks a join tie across rails by nearest-item distance, not union distance", () => {
    // Two bottom rails: a compact one and a wide-union one whose nearest item is
    // farther off. The point sits closer to the compact rail's item.
    const widePane: PaneSize = { width: 500, height: 300 };
    const rails: RailGeometry[] = [
      {
        id: "compact",
        edge: "bottom",
        rect: rect(100, 280, 40, 20),
        itemRects: [rect(100, 280, 40, 20)],
      },
      {
        id: "wide",
        edge: "bottom",
        rect: rect(0, 280, 460, 20), // union brushes the point, but its items don't
        itemRects: [rect(0, 280, 40, 20), rect(420, 280, 40, 20)],
      },
    ];

    // x 150 is 10px from "compact"'s item, 110px from "wide"'s nearest item.
    const wideGap = { edgeSnapPx: 40, joinGapPx: 120 };
    expect(resolveDrop({ x: 150, y: 295 }, widePane, rails, wideGap)).toEqual({
      kind: "join",
      railId: "compact",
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

  it("refuses a disallowed edge: a point at the left edge resolves none for a bottom/top-only item", () => {
    // 5px from left — but left isn't allowed, and the nearest allowed edge
    // (top/bottom at 150px) is far past edgeSnapPx.
    expect(resolveDrop({ x: 5, y: 150 }, pane, [], thresholds, ["bottom", "top"])).toEqual({
      kind: "none",
    });
  });

  it("still docks on an allowed edge under a constraint", () => {
    expect(resolveDrop({ x: 200, y: 295 }, pane, [], thresholds, ["bottom", "top"])).toEqual({
      kind: "dock",
      edge: "bottom",
      offset: 0.5,
    });
  });

  it("redirects a corner point to the allowed edge even when a disallowed one is nearer", () => {
    // (5, 10): left is 5px, top is 10px — left is disallowed, top allowed and
    // within snap, so top wins instead of the drop dying at the corner.
    expect(resolveDrop({ x: 5, y: 10 }, pane, [], thresholds, ["bottom", "top"])).toEqual({
      kind: "dock",
      edge: "top",
      offset: 5 / 400,
    });
  });

  it("never joins a rail on a disallowed edge", () => {
    const rails: RailGeometry[] = [
      {
        id: "left-strip",
        edge: "left",
        rect: rect(0, 90, 20, 80),
        itemRects: [rect(0, 90, 20, 80)],
      },
    ];
    expect(resolveDrop({ x: 5, y: 120 }, pane, rails, thresholds, ["bottom", "top"])).toEqual({
      kind: "none",
    });
  });

  it("treats an absent or empty constraint as unconstrained", () => {
    expect(resolveDrop({ x: 5, y: 150 }, pane, [], thresholds, [])).toEqual(
      resolveDrop({ x: 5, y: 150 }, pane, [], thresholds),
    );
  });
});
