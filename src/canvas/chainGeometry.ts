import type { Point } from "./viewport";

export type ChainNode = {
  sceneId: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ChainEdge = {
  fromSceneId: string;
  toSceneId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type GraphBounds = Rect;

/**
 * Beyond this distance from every other routed card's center, a dragged card
 * is off the chain. A hair over the deck stride (1200) so dragging along the
 * row can never orphan by accident; breaking loose is a deliberate pull.
 */
export const CHAIN_TETHER_RADIUS = 1300;

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function centerOf(rect: Rect): Point {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

/** Fraction of the (dx, dy) segment at which the rect's boundary is crossed. */
function boundaryFraction(rect: Rect, dx: number, dy: number): number {
  const fx = dx !== 0 ? rect.width / 2 / Math.abs(dx) : Number.POSITIVE_INFINITY;
  const fy = dy !== 0 ? rect.height / 2 / Math.abs(dy) : Number.POSITIVE_INFINITY;

  return Math.min(fx, fy);
}

export function rectBoundaryPoint(rect: Rect, toward: Point): Point {
  const center = centerOf(rect);
  const dx = toward.x - center.x;
  const dy = toward.y - center.y;

  if (dx === 0 && dy === 0) {
    return center;
  }

  const fraction = Math.min(1, boundaryFraction(rect, dx, dy));

  return { x: round(center.x + dx * fraction), y: round(center.y + dy * fraction) };
}

export function chainEdges({ nodes }: { nodes: ChainNode[] }): ChainEdge[] {
  const edges: ChainEdge[] = [];

  for (let index = 0; index < nodes.length - 1; index += 1) {
    const from = nodes[index];
    const to = nodes[index + 1];
    const fromCenter = centerOf(from);
    const toCenter = centerOf(to);
    const dx = toCenter.x - fromCenter.x;
    const dy = toCenter.y - fromCenter.y;
    const fromFraction = boundaryFraction(from, dx, dy);
    const toFraction = boundaryFraction(to, dx, dy);
    // Overlapping rects leave no boundary gap: draw center to center.
    const overlapping = (dx === 0 && dy === 0) || fromFraction + toFraction >= 1;

    edges.push({
      fromSceneId: from.sceneId,
      toSceneId: to.sceneId,
      x1: round(overlapping ? fromCenter.x : fromCenter.x + dx * fromFraction),
      y1: round(overlapping ? fromCenter.y : fromCenter.y + dy * fromFraction),
      x2: round(overlapping ? toCenter.x : toCenter.x - dx * toFraction),
      y2: round(overlapping ? toCenter.y : toCenter.y - dy * toFraction),
    });
  }

  return edges;
}

export function chainInsertionIndex({
  centers,
  position,
}: {
  centers: Point[];
  position: Point;
}): number {
  return centers.filter(
    (center) => center.x < position.x || (center.x === position.x && center.y < position.y),
  ).length;
}

export function distanceToNearestCenter({
  centers,
  position,
}: {
  centers: Point[];
  position: Point;
}): number {
  if (centers.length === 0) {
    return Number.POSITIVE_INFINITY;
  }

  return Math.min(
    ...centers.map((center) => Math.hypot(center.x - position.x, center.y - position.y)),
  );
}

export function graphBounds(rects: Rect[], margin: number): GraphBounds | null {
  if (rects.length === 0) {
    return null;
  }

  const minX = Math.min(...rects.map((rect) => rect.x)) - margin;
  const minY = Math.min(...rects.map((rect) => rect.y)) - margin;
  const maxX = Math.max(...rects.map((rect) => rect.x + rect.width)) + margin;
  const maxY = Math.max(...rects.map((rect) => rect.y + rect.height)) + margin;

  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
