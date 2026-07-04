import type { SceneComponent, SceneDefinition, SceneKind } from "./types";

export function PlaceholderScene({ scene }: { scene: SceneDefinition }) {
  return (
    <section className={`scene scene-${scene.kind}`} aria-label={scene.title}>
      {scene.eyebrow ? <p className="scene-eyebrow">{scene.eyebrow}</p> : null}
      <h2>{scene.title}</h2>
      {scene.body ? <p>{scene.body}</p> : null}
      {scene.accent}
      {scene.content}
    </section>
  );
}

export const sceneRegistry: Record<SceneKind, SceneComponent> = {
  title: PlaceholderScene,
  annotation: PlaceholderScene,
  data: PlaceholderScene,
  media: PlaceholderScene,
  custom: PlaceholderScene,
};

export function getSceneComponent(kind: SceneKind): SceneComponent {
  return sceneRegistry[kind];
}
