import { describe, expect, it } from "vitest";
import type { SceneDefinition } from "../scenes/types";
import {
  appendFrameToRoute,
  cameraTargetForSceneFrame,
  createSceneAtAttention,
  frameViewportForScene,
  parseCanvasAddress,
  scaleBandForScale,
  sceneAtScreenPoint,
  screenPointToCanvasPoint,
} from "./canvasModel";

const originScene: SceneDefinition = {
  id: "origin",
  kind: "title",
  x: 0,
  y: 0,
  width: 960,
  height: 540,
  title: "Origin",
};

describe("canvasModel", () => {
  it("converts a screen attention point into canvas coordinates", () => {
    expect(
      screenPointToCanvasPoint({
        viewport: { x: -100, y: 50, scale: 2 },
        point: { x: 500, y: 300 },
      }),
    ).toEqual({ x: 300, y: 125 });
  });

  it("creates a scene centered at the attention point with a stable id", () => {
    const result = createSceneAtAttention({
      existingScenes: [originScene],
      viewport: { x: -100, y: 50, scale: 2 },
      attentionPoint: { x: 500, y: 300 },
      title: "Sketch camera control",
    });

    expect(result.scene).toMatchObject({
      id: "scene-002",
      kind: "custom",
      x: -60,
      y: -85,
      width: 720,
      height: 420,
      title: "Sketch camera control",
      eyebrow: "New scene",
    });
    expect(result.cameraTarget).toEqual({
      id: "scene-002",
      x: 300,
      y: 125,
      scale: 0.9,
    });
  });

  it("frames the current viewport for a scene", () => {
    const frame = frameViewportForScene({
      scene: originScene,
      viewport: { x: -320, y: -100, scale: 0.8 },
      viewportSize: { width: 1280, height: 720 },
      frameNumber: 2,
    });

    expect(frame).toEqual({
      id: "origin-frame-002",
      sceneId: "origin",
      label: "Origin frame 002",
      target: {
        id: "origin-frame-002",
        x: 1200,
        y: 575,
        scale: 0.8,
      },
    });
  });

  it("creates a camera target that fits a scene inside the viewport", () => {
    expect(
      cameraTargetForSceneFrame({
        scene: originScene,
        viewportSize: { width: 1200, height: 800 },
        padding: 32,
      }),
    ).toEqual({
      id: "origin-frame",
      x: 480,
      y: 270,
      scale: 1.1833,
    });
  });

  it("finds a scene under a screen point", () => {
    const annotationScene: SceneDefinition = {
      id: "annotation",
      kind: "annotation",
      x: 1200,
      y: 120,
      width: 720,
      height: 420,
      title: "Annotation",
    };

    expect(
      sceneAtScreenPoint({
        scenes: [originScene, annotationScene],
        viewport: { x: -100, y: -40, scale: 0.5 },
        point: { x: 560, y: 120 },
      })?.id,
    ).toBe("annotation");
  });

  it("appends a frame to a route without duplicating an existing frame id", () => {
    expect(appendFrameToRoute(["origin-frame-001"], "origin-frame-002")).toEqual([
      "origin-frame-001",
      "origin-frame-002",
    ]);
    expect(appendFrameToRoute(["origin-frame-001"], "origin-frame-001")).toEqual([
      "origin-frame-001",
    ]);
  });

  it("names scale bands from the current zoom level", () => {
    expect(scaleBandForScale(0.25)).toBe("world");
    expect(scaleBandForScale(0.55)).toBe("map");
    expect(scaleBandForScale(1)).toBe("focus");
    expect(scaleBandForScale(2.25)).toBe("detail");
  });

  it("parses a URL-oriented canvas address", () => {
    expect(parseCanvasAddress("?presentation=self-demo&scene=origin&frame=origin-frame-002&scale=0.85")).toEqual({
      presentationId: "self-demo",
      sceneId: "origin",
      frameId: "origin-frame-002",
      scale: 0.85,
    });
  });

  it("leaves scale undefined when an address omits scale", () => {
    expect(parseCanvasAddress("scene=origin")).toEqual({
      presentationId: undefined,
      sceneId: "origin",
      frameId: undefined,
      scale: undefined,
    });
  });
});
