import type { SceneDefinition } from "../scenes/types";

type PresentationStageProps = {
  scene?: SceneDefinition;
};

export function PresentationStage({ scene }: PresentationStageProps) {
  if (!scene) {
    return null;
  }

  return (
    <section
      className="presentation-stage"
      role="region"
      aria-label="Presentation stage"
      data-testid="presentation-stage"
      data-scene-id={scene.id}
    >
      {/* The stage is the shipped page: author-supplied content only. Title,
          eyebrow, and body are workbench metadata and never render here. */}
      <div className="presentation-stage-surface">{scene.content}</div>
    </section>
  );
}
