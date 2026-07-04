import type { SceneComponent, SceneKind } from "./types";
import {
  AnnotationScene,
  CustomScene,
  DataScene,
  MediaScene,
  TitleScene,
} from "./primitives";

export const sceneRegistry: Record<SceneKind, SceneComponent> = {
  title: TitleScene,
  annotation: AnnotationScene,
  data: DataScene,
  media: MediaScene,
  custom: CustomScene,
};

export function getSceneComponent(kind: SceneKind): SceneComponent {
  return sceneRegistry[kind];
}
