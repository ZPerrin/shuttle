import { getSceneComponent } from "../scenes/registry";
import type { SceneDefinition } from "../scenes/types";

type PresentationStageProps = {
  scene?: SceneDefinition;
};

export function PresentationStage({ scene }: PresentationStageProps) {
  if (!scene) {
    return null;
  }

  const SceneComponent = getSceneComponent(scene.kind);

  return (
    <section
      className="presentation-stage"
      role="region"
      aria-label="Presentation stage"
      data-testid="presentation-stage"
      data-scene-id={scene.id}
    >
      <div className="presentation-stage-surface">
        <SceneComponent scene={scene} />
      </div>
    </section>
  );
}
