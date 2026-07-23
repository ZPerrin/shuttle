import type { LayoutRect } from "./interaction";
import type { ChromeEdge } from "./ChromeSystem";

export type DragThresholds = { edgeSnapPx: number; joinGapPx: number };

export type RailGeometry = {
  id: string;
  edge: ChromeEdge;
  /** The rail's tab-run bounding box, pane layout coordinates. */
  rect: LayoutRect;
  /** Each item's lip tab, in rail order, pane layout coordinates. */
  itemRects: LayoutRect[];
};

export type PaneSize = { width: number; height: number };

export type DropVerdict =
  | { kind: "join"; railId: string; index: number }
  | { kind: "dock"; edge: ChromeEdge; offset: number }
  | { kind: "none" };

/** Signed distance from a point to each pane edge (negative once past it). */
function edgeDistances(point: { x: number; y: number }, pane: PaneSize) {
  return {
    top: point.y,
    bottom: pane.height - point.y,
    left: point.x,
    right: pane.width - point.x,
  };
}

/** Point-to-rect distance; 0 when the point is inside (or on the border). */
function distanceToRect(point: { x: number; y: number }, rect: LayoutRect): number {
  const dx = Math.max(rect.x - point.x, 0, point.x - (rect.x + rect.width));
  const dy = Math.max(rect.y - point.y, 0, point.y - (rect.y + rect.height));
  return Math.hypot(dx, dy);
}

/** The nearest point-to-item distance across a rail's item lips. A rail whose
 *  run floats to one end of the edge (the bottom bank's cluster rides to the far
 *  end via margin auto) leaves a wide GAP in its union rect; qualifying join on
 *  the union would let that gap monopolize the whole edge, so we measure to the
 *  ITEMS themselves — the nearest lip is what "close enough to join" really means. */
function minItemDistance(point: { x: number; y: number }, itemRects: LayoutRect[]): number {
  return itemRects.reduce((best, item) => Math.min(best, distanceToRect(point, item)), Infinity);
}

/** The along-edge axis is horizontal for top/bottom rails, vertical for left/right. */
function isHorizontalEdge(edge: ChromeEdge): boolean {
  return edge === "top" || edge === "bottom";
}

function alongEdgeCoord(point: { x: number; y: number }, edge: ChromeEdge): number {
  return isHorizontalEdge(edge) ? point.x : point.y;
}

function alongEdgeMid(rect: LayoutRect, edge: ChromeEdge): number {
  return isHorizontalEdge(edge) ? rect.x + rect.width / 2 : rect.y + rect.height / 2;
}

/** Insertion index: before the first item whose midpoint is past the point. */
function insertionIndex(point: { x: number; y: number }, edge: ChromeEdge, itemRects: LayoutRect[]): number {
  const coord = alongEdgeCoord(point, edge);
  const index = itemRects.findIndex((item) => coord < alongEdgeMid(item, edge));
  return index === -1 ? itemRects.length : index;
}

/**
 * Resolve where a dropped chrome tab lands: joining a rail's run, docking a
 * fresh rail on an edge, or snapping back home. All inputs are pane layout
 * coordinates (see `clientPointInLayout` / `descendantRectInLayout`).
 *
 * `allowedEdges` is the item's edge constraint (the layer-3 escape hatch for
 * content that can't reflow): only listed edges can win, so a drop toward a
 * disallowed edge resolves `none` — the preview never hints it and the tab
 * snaps home. Omitted (or empty) means every edge is fair game.
 */
export function resolveDrop(
  point: { x: number; y: number },
  pane: PaneSize,
  rails: RailGeometry[],
  thresholds: DragThresholds,
  allowedEdges?: ChromeEdge[],
): DropVerdict {
  const distances = edgeDistances(point, pane);
  const edges = (Object.keys(distances) as ChromeEdge[]).filter(
    (edge) => !allowedEdges || allowedEdges.length === 0 || allowedEdges.includes(edge),
  );
  const winningEdge = edges.reduce((best, edge) => (distances[edge] < distances[best] ? edge : best));

  if (distances[winningEdge] > thresholds.edgeSnapPx) {
    return { kind: "none" };
  }

  // A rail qualifies to join when the point is within joinGapPx of its NEAREST
  // item lip — not its union rect. The union spans any gap between a floated run
  // and a far-drifted item (the bottom cluster), so union-qualifying would make
  // every point on that edge a join and starve the dock; item-distance keeps the
  // gap dockable. Tie-break qualifying rails by that same nearest-item distance.
  const candidates = rails
    .filter((rail) => rail.edge === winningEdge)
    .map((rail) => ({ rail, distance: minItemDistance(point, rail.itemRects) }))
    .filter((candidate) => candidate.distance <= thresholds.joinGapPx);

  if (candidates.length > 0) {
    const nearest = candidates.reduce((best, candidate) =>
      candidate.distance < best.distance ? candidate : best,
    );
    return {
      kind: "join",
      railId: nearest.rail.id,
      index: insertionIndex(point, winningEdge, nearest.rail.itemRects),
    };
  }

  const offset = isHorizontalEdge(winningEdge) ? point.x / pane.width : point.y / pane.height;
  return { kind: "dock", edge: winningEdge, offset: Math.min(1, Math.max(0, offset)) };
}
