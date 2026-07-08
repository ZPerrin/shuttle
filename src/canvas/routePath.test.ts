import { describe, expect, it } from "vitest";
import type { CameraFrame } from "../workbench/canvasModel";
import type { SceneDefinition } from "../scenes/types";
import { routeBounds, routePathD, routeWaypoints } from "./routePath";

function makeScene(id: string, x: number, y: number): SceneDefinition {
  return {
    id,
    kind: "title",
    x,
    y,
    width: 960,
    height: 540,
    title: `${id} scene`,
  };
}

function makeFrame(sceneId: string, x: number, y: number): CameraFrame {
  return {
    id: `${sceneId}-frame-001`,
    sceneId,
    label: `${sceneId} frame 001`,
    target: { id: `${sceneId}-frame-001`, x, y, scale: 1 },
  };
}

const scenes = [makeScene("a", 0, 0), makeScene("b", 1200, 120), makeScene("c", 2400, 0)];
const frames = [makeFrame("a", 480, 270), makeFrame("b", 1680, 390), makeFrame("c", 2880, 270)];

describe("routeWaypoints", () => {
  it("orders waypoints by the route and berths them below each scene", () => {
    const waypoints = routeWaypoints({
      frames,
      routeFrameIds: ["b-frame-001", "a-frame-001"],
      scenes,
    });

    expect(waypoints).toEqual([
      { frameId: "b-frame-001", label: "b frame 001", x: 1680, y: 120 + 540 + 56 },
      { frameId: "a-frame-001", label: "a frame 001", x: 480, y: 0 + 540 + 56 },
    ]);
  });

  it("skips route ids that have no frame", () => {
    const waypoints = routeWaypoints({
      frames,
      routeFrameIds: ["ghost", "a-frame-001"],
      scenes,
    });

    expect(waypoints.map((waypoint) => waypoint.frameId)).toEqual(["a-frame-001"]);
  });

  it("falls back to the frame target when the scene is unknown", () => {
    const waypoints = routeWaypoints({
      frames,
      routeFrameIds: ["a-frame-001"],
      scenes: [],
    });

    expect(waypoints[0]).toMatchObject({ x: 480, y: 270 });
  });
});

describe("routePathD", () => {
  it("returns an empty path for fewer than two points", () => {
    expect(routePathD([])).toBe("");
    expect(routePathD([{ x: 1, y: 2 }])).toBe("");
  });

  it("draws a straight segment for exactly two points", () => {
    expect(routePathD([{ x: 0, y: 0 }, { x: 100, y: 50 }])).toBe("M 0 0 L 100 50");
  });

  it("draws a smooth cubic path through three or more points", () => {
    const d = routePathD([
      { x: 0, y: 0 },
      { x: 100, y: 100 },
      { x: 200, y: 0 },
    ]);

    expect(d.startsWith("M 0 0")).toBe(true);
    expect(d.match(/C /g)).toHaveLength(2);
  });
});

describe("routeBounds", () => {
  it("returns null for no points", () => {
    expect(routeBounds([], 10)).toBeNull();
  });

  it("wraps the points with the given margin", () => {
    expect(routeBounds([{ x: 10, y: 20 }, { x: 110, y: 220 }], 40)).toEqual({
      x: -30,
      y: -20,
      width: 180,
      height: 280,
    });
  });
});
