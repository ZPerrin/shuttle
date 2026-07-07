import type { CameraTarget } from "../canvas/viewport";
import type { SceneDefinition } from "../scenes/types";
import { CANVAS_SLIDE_SIZE } from "../workbench/canvasModel";

export type WorkbenchStory = {
  scenes: SceneDefinition[];
  cameraTargets: CameraTarget[];
  route: string[];
};

const scenes: SceneDefinition[] = [
  {
    id: "origin",
    kind: "title",
    x: 0,
    y: 0,
    width: CANVAS_SLIDE_SIZE.width,
    height: CANVAS_SLIDE_SIZE.height,
    title: "Infinite canvas workbench",
    eyebrow: "Shuttle self-demo",
    body: "A browser-native presentation lab staged on a shared canvas.",
    content: "Start here, then move right through the neighboring scenes.",
  },
  {
    id: "annotation",
    kind: "annotation",
    x: 1200,
    y: 120,
    width: CANVAS_SLIDE_SIZE.width,
    height: CANVAS_SLIDE_SIZE.height,
    title: "Annotation callouts",
    eyebrow: "Guided explanation",
    body: "Layer editorial notes over the canvas without leaving the flow.",
    content: "This placeholder scene stands in for annotation treatments.",
  },
  {
    id: "data",
    kind: "data",
    x: 2200,
    y: 320,
    width: CANVAS_SLIDE_SIZE.width,
    height: CANVAS_SLIDE_SIZE.height,
    title: "Data snapshots",
    eyebrow: "Instrumented views",
    body: "Bring structured evidence into the story without breaking pace.",
    content: "Charts, tables, and live metrics can live in this scene class.",
  },
  {
    id: "media",
    kind: "media",
    x: 3180,
    y: 160,
    width: CANVAS_SLIDE_SIZE.width,
    height: CANVAS_SLIDE_SIZE.height,
    title: "Media moments",
    eyebrow: "Visual proof",
    body: "Screens, clips, and assets anchor the story in a concrete artifact.",
    content: "Use this space for embedded visuals or live media later on.",
  },
  {
    id: "custom",
    kind: "custom",
    x: 4300,
    y: 420,
    width: CANVAS_SLIDE_SIZE.width,
    height: CANVAS_SLIDE_SIZE.height,
    title: "Custom experiments",
    eyebrow: "Open surface",
    body: "Specialized scenes can grow here once the pattern repeats enough.",
    content: "This placeholder reserves space for expressive bespoke work.",
  },
];

const cameraTargets: CameraTarget[] = [
  { id: "origin", x: 480, y: 270, scale: 1 },
  { id: "annotation", x: 1680, y: 390, scale: 0.85 },
  { id: "data", x: 2680, y: 590, scale: 0.8 },
  { id: "media", x: 3660, y: 430, scale: 0.78 },
  { id: "custom", x: 4780, y: 690, scale: 0.74 },
];

export const workbenchStory: WorkbenchStory = {
  scenes,
  cameraTargets,
  route: scenes.map((scene) => scene.id),
};
