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

/** True when the point falls within `rect` expanded by `gap` on every side. */
function withinExpandedRect(point: { x: number; y: number }, rect: LayoutRect, gap: number): boolean {
  return (
    point.x >= rect.x - gap &&
    point.x <= rect.x + rect.width + gap &&
    point.y >= rect.y - gap &&
    point.y <= rect.y + rect.height + gap
  );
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
 */
export function resolveDrop(
  point: { x: number; y: number },
  pane: PaneSize,
  rails: RailGeometry[],
  thresholds: DragThresholds,
): DropVerdict {
  const distances = edgeDistances(point, pane);
  const edges = Object.keys(distances) as ChromeEdge[];
  const winningEdge = edges.reduce((best, edge) => (distances[edge] < distances[best] ? edge : best));

  if (distances[winningEdge] > thresholds.edgeSnapPx) {
    return { kind: "none" };
  }

  const candidates = rails.filter(
    (rail) => rail.edge === winningEdge && withinExpandedRect(point, rail.rect, thresholds.joinGapPx),
  );

  if (candidates.length > 0) {
    const nearest = candidates.reduce((best, rail) =>
      distanceToRect(point, rail.rect) < distanceToRect(point, best.rect) ? rail : best,
    );
    return { kind: "join", railId: nearest.id, index: insertionIndex(point, winningEdge, nearest.itemRects) };
  }

  const offset = isHorizontalEdge(winningEdge) ? point.x / pane.width : point.y / pane.height;
  return { kind: "dock", edge: winningEdge, offset: Math.min(1, Math.max(0, offset)) };
}
