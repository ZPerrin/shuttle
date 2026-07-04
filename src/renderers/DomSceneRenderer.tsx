import { getSceneComponent } from "../scenes/registry";
import type { SceneDefinition } from "../scenes/types";

type DomSceneRendererProps = {
  scenes: SceneDefinition[];
};

export function DomSceneRenderer({ scenes }: DomSceneRendererProps) {
  return (
    <>
      {scenes.map((scene) => {
        const SceneComponent = getSceneComponent(scene.kind);

        return (
          <article
            key={scene.id}
            className="scene-node"
            data-scene-id={scene.id}
            style={{
              width: scene.width,
              height: scene.height,
              transform: `translate3d(${scene.x}px, ${scene.y}px, 0)`,
            }}
          >
            <SceneComponent scene={scene} />
          </article>
        );
      })}
    </>
  );
}
