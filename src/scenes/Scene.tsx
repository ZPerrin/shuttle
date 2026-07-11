import type { SceneComponentProps } from "./types";

export function Scene({ scene }: SceneComponentProps) {
  return (
    <section className="scene" role="region" aria-label={scene.title}>
      {scene.eyebrow ? <p className="scene-eyebrow">{scene.eyebrow}</p> : null}
      <h2>{scene.title}</h2>
      {scene.body ? <p className="scene-body">{scene.body}</p> : null}
      {scene.accent ? <div className="scene-accent">{scene.accent}</div> : null}
      {scene.content ? <div className="scene-content">{scene.content}</div> : null}
    </section>
  );
}
