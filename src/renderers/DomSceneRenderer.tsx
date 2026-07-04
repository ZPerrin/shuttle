import { getSceneComponent } from "../scenes/registry";
import type { SceneDefinition } from "../scenes/types";

type DomSceneRendererProps = {
  scenes: SceneDefinition[];
  activeSceneId?: string;
  framedSceneIds?: string[];
};

export function DomSceneRenderer({ scenes, activeSceneId, framedSceneIds = [] }: DomSceneRendererProps) {
  const framedSceneSet = new Set(framedSceneIds);

  return (
    <>
      {scenes.map((scene) => {
        const SceneComponent = getSceneComponent(scene.kind);
        const isActive = scene.id === activeSceneId;
        const isFramed = framedSceneSet.has(scene.id);

        return (
          <article
            key={scene.id}
            className={`scene-node${isActive ? " scene-node-active" : ""}${
              isFramed ? " scene-node-framed" : ""
            }`}
            data-testid={`scene-node-${scene.id}`}
            data-scene-id={scene.id}
            data-active={isActive ? "true" : "false"}
            data-framed={isFramed ? "true" : "false"}
            style={{
              width: scene.width,
              height: scene.height,
              transform: `translate3d(${scene.x}px, ${scene.y}px, 0)`,
            }}
          >
            {isFramed ? <span className="scene-frame-marker">Frame saved</span> : null}
            <SceneComponent scene={scene} />
          </article>
        );
      })}
    </>
  );
}
