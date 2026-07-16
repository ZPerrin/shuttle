import type { Vec2 } from "./gears";

/** Open polyline path through the given points. */
export const polylinePath = (points: Vec2[]): string =>
  points.length === 0
    ? ""
    : `M ${points.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(" L ")}`;
