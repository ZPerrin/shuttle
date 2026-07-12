import type { SceneComponentProps } from "./types";

/**
 * The canvas card: the rendered slide plus a padded margin that gives the
 * pointer something to grab without touching the content. The slide itself
 * is the label a human navigates by; only the id identifies it to tools.
 */
export function Scene({ scene }: SceneComponentProps) {
  return (
    <section className="scene" role="region" aria-label={scene.id}>
      {scene.content ? <div className="scene-content">{scene.content}</div> : null}
    </section>
  );
}
