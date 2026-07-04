import type { CameraTarget, Point, Size, ViewportState } from "../canvas/viewport";
import type { SceneDefinition, SceneKind } from "../scenes/types";

export type CanvasMotionName = "snap" | "glide" | "drift";
export type ScaleBand = "world" | "map" | "focus" | "detail";

export type CanvasMotionPreset = {
  name: CanvasMotionName;
  durationMs: number;
};

export type CameraFrame = {
  id: string;
  sceneId: string;
  label: string;
  target: CameraTarget;
};

export type CanvasAddress = {
  presentationId?: string;
  sceneId?: string;
  frameId?: string;
  scale?: number;
  motion?: CanvasMotionName;
};

type ScreenPointToCanvasPointOptions = {
  viewport: ViewportState;
  point: Point;
};

type CreateSceneOptions = {
  existingScenes: SceneDefinition[];
  viewport: ViewportState;
  attentionPoint: Point;
  title: string;
  kind?: SceneKind;
};

type FrameViewportOptions = {
  scene: SceneDefinition;
  viewport: ViewportState;
  viewportSize: Size;
  frameNumber: number;
};

const DEFAULT_SCENE_WIDTH = 720;
const DEFAULT_SCENE_HEIGHT = 420;

const motionPresets: Record<CanvasMotionName, CanvasMotionPreset> = {
  snap: { name: "snap", durationMs: 120 },
  glide: { name: "glide", durationMs: 360 },
  drift: { name: "drift", durationMs: 900 },
};

function numberCode(input: number): string {
  return input.toString().padStart(3, "0");
}

function titleCase(input: string): string {
  return input.replace(/\b\w/g, (character) => character.toUpperCase());
}

function isCanvasMotionName(input: string): input is CanvasMotionName {
  return input === "snap" || input === "glide" || input === "drift";
}

export function screenPointToCanvasPoint({ viewport, point }: ScreenPointToCanvasPointOptions): Point {
  return {
    x: Math.round(((point.x - viewport.x) / viewport.scale) * 100) / 100,
    y: Math.round(((point.y - viewport.y) / viewport.scale) * 100) / 100,
  };
}

export function createSceneAtAttention({
  existingScenes,
  viewport,
  attentionPoint,
  title,
  kind = "custom",
}: CreateSceneOptions): { scene: SceneDefinition; cameraTarget: CameraTarget } {
  const center = screenPointToCanvasPoint({ viewport, point: attentionPoint });
  const sceneNumber = existingScenes.length + 1;
  const id = `scene-${numberCode(sceneNumber)}`;

  return {
    scene: {
      id,
      kind,
      x: center.x - DEFAULT_SCENE_WIDTH / 2,
      y: center.y - DEFAULT_SCENE_HEIGHT / 2,
      width: DEFAULT_SCENE_WIDTH,
      height: DEFAULT_SCENE_HEIGHT,
      title: title.trim() || `Scene ${numberCode(sceneNumber)}`,
      eyebrow: "New scene",
      body: "A canvas-native scene created at the current attention point.",
      content: "Frame it, route it, or jump back to it from the canvas address.",
    },
    cameraTarget: {
      id,
      x: center.x,
      y: center.y,
      scale: 0.9,
    },
  };
}

export function frameViewportForScene({
  scene,
  viewport,
  viewportSize,
  frameNumber,
}: FrameViewportOptions): CameraFrame {
  const frameCode = numberCode(frameNumber);
  const id = `${scene.id}-frame-${frameCode}`;
  const target = screenPointToCanvasPoint({
    viewport,
    point: {
      x: viewportSize.width / 2,
      y: viewportSize.height / 2,
    },
  });

  return {
    id,
    sceneId: scene.id,
    label: `${titleCase(scene.title)} frame ${frameCode}`,
    target: {
      id,
      x: target.x,
      y: target.y,
      scale: viewport.scale,
    },
  };
}

export function appendFrameToRoute(routeFrameIds: string[], frameId: string): string[] {
  if (routeFrameIds.includes(frameId)) {
    return routeFrameIds;
  }

  return [...routeFrameIds, frameId];
}

export function scaleBandForScale(scale: number): ScaleBand {
  if (scale < 0.4) {
    return "world";
  }

  if (scale < 0.8) {
    return "map";
  }

  if (scale < 1.8) {
    return "focus";
  }

  return "detail";
}

export function motionPresetForName(name: CanvasMotionName): CanvasMotionPreset {
  return motionPresets[name];
}

export function parseCanvasAddress(input: string): CanvasAddress {
  const params = new URLSearchParams(input.startsWith("?") ? input.slice(1) : input);
  const motion = params.get("motion");
  const scaleParam = params.get("scale");
  const scale = scaleParam === null ? undefined : Number(scaleParam);

  return {
    presentationId: params.get("presentation") ?? undefined,
    sceneId: params.get("scene") ?? undefined,
    frameId: params.get("frame") ?? undefined,
    scale: typeof scale === "number" && Number.isFinite(scale) ? scale : undefined,
    motion: motion && isCanvasMotionName(motion) ? motion : undefined,
  };
}
