import type { ReactNode } from "react";
import type { SceneComponentProps } from "./types";

function SceneBody({
  scene,
  headingLevel,
}: SceneComponentProps & { headingLevel: "h1" | "h2" }) {
  const HeadingTag = headingLevel;

  return (
    <section className={`scene scene-${scene.kind}`} role="region" aria-label={scene.title}>
      {scene.eyebrow ? <p className="scene-eyebrow">{scene.eyebrow}</p> : null}
      <HeadingTag>{scene.title}</HeadingTag>
      {scene.body ? <p className="scene-body">{scene.body}</p> : null}
      {scene.accent ? <div className="scene-accent">{scene.accent}</div> : null}
      {scene.content ? <div className="scene-content">{scene.content}</div> : null}
    </section>
  );
}

function MediaBody({ content }: { content?: ReactNode }) {
  if (!content) {
    return null;
  }

  return <div className="scene-media">{content}</div>;
}

export function TitleScene(props: SceneComponentProps) {
  return <SceneBody {...props} headingLevel="h1" />;
}

export function AnnotationScene(props: SceneComponentProps) {
  return <SceneBody {...props} headingLevel="h2" />;
}

export function DataScene(props: SceneComponentProps) {
  return <SceneBody {...props} headingLevel="h2" />;
}

export function MediaScene({ scene }: SceneComponentProps) {
  return (
    <section className={`scene scene-${scene.kind}`} role="region" aria-label={scene.title}>
      {scene.eyebrow ? <p className="scene-eyebrow">{scene.eyebrow}</p> : null}
      <h2>{scene.title}</h2>
      {scene.body ? <p className="scene-body">{scene.body}</p> : null}
      <MediaBody content={scene.content} />
      {scene.accent ? <div className="scene-accent">{scene.accent}</div> : null}
    </section>
  );
}

export function CustomScene(props: SceneComponentProps) {
  return <SceneBody {...props} headingLevel="h2" />;
}
