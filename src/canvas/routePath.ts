import type { CameraFrame } from "../workbench/canvasModel";
import type { SceneDefinition } from "../scenes/types";
import type { Point } from "./viewport";

export type RouteWaypoint = {
  frameId: string;
  label: string;
  x: number;
  y: number;
};

type RouteWaypointsOptions = {
  frames: CameraFrame[];
  routeFrameIds: string[];
  scenes: SceneDefinition[];
};

type RouteBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

// Markers berth in the open canvas below each scene card, metro-map style,
// instead of occluding the scene content at its camera target.
const BERTH_DROP = 56;

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export function routeWaypoints({
  frames,
  routeFrameIds,
  scenes,
}: RouteWaypointsOptions): RouteWaypoint[] {
  const framesById = new Map(frames.map((frame) => [frame.id, frame]));
  const scenesById = new Map(scenes.map((scene) => [scene.id, scene]));

  return routeFrameIds.flatMap((frameId) => {
    const frame = framesById.get(frameId);

    if (!frame) {
      return [];
    }

    const scene = scenesById.get(frame.sceneId);

    return [
      {
        frameId,
        label: frame.label,
        x: frame.target.x,
        y: scene ? scene.y + scene.height + BERTH_DROP : frame.target.y,
      },
    ];
  });
}

export function routePathD(points: Point[]): string {
  if (points.length < 2) {
    return "";
  }

  const start = `M ${round(points[0].x)} ${round(points[0].y)}`;

  if (points.length === 2) {
    return `${start} L ${round(points[1].x)} ${round(points[1].y)}`;
  }

  // Catmull-Rom through every waypoint, emitted as cubic Béziers, so the
  // authored camera path reads as one gesture rather than a wire diagram.
  let d = start;

  for (let index = 0; index < points.length - 1; index += 1) {
    const before = points[Math.max(0, index - 1)];
    const from = points[index];
    const to = points[index + 1];
    const after = points[Math.min(points.length - 1, index + 2)];
    const control1 = { x: from.x + (to.x - before.x) / 6, y: from.y + (to.y - before.y) / 6 };
    const control2 = { x: to.x - (after.x - from.x) / 6, y: to.y - (after.y - from.y) / 6 };

    d += ` C ${round(control1.x)} ${round(control1.y)}, ${round(control2.x)} ${round(control2.y)}, ${round(to.x)} ${round(to.y)}`;
  }

  return d;
}

export function routeBounds(points: Point[], margin: number): RouteBounds | null {
  if (points.length === 0) {
    return null;
  }

  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const minX = Math.min(...xs) - margin;
  const minY = Math.min(...ys) - margin;

  return {
    x: minX,
    y: minY,
    width: Math.max(...xs) + margin - minX,
    height: Math.max(...ys) + margin - minY,
  };
}
