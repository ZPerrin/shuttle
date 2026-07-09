import { getSceneComponent } from "../scenes/registry";
import type { SceneDefinition } from "../scenes/types";
import { carouselDepthForScene, type DeckLayoutMode } from "../workbench/canvasModel";

type DomSceneRendererProps = {
  scenes: SceneDefinition[];
  activeSceneId?: string;
  framedSceneIds?: string[];
  deckLayoutMode?: DeckLayoutMode;
  draggingSceneId?: string;
  routedSceneIds?: string[];
};

export function DomSceneRenderer({
  scenes,
  activeSceneId,
  framedSceneIds = [],
  deckLayoutMode = "free",
  draggingSceneId,
  routedSceneIds = [],
}: DomSceneRendererProps) {
  const framedSceneSet = new Set(framedSceneIds);
  const routedSceneSet = new Set(routedSceneIds);

  return (
    <>
      {scenes.map((scene, index) => {
        const SceneComponent = getSceneComponent(scene.kind);
        const isActive = scene.id === activeSceneId;
        const isFramed = framedSceneSet.has(scene.id);
        const isDragging = scene.id === draggingSceneId;
        // Framed but off the chain: legible as an orphan at rest.
        const isOrphan = isFramed && !routedSceneSet.has(scene.id);
        const deckLayoutClass =
          deckLayoutMode === "free" ? "" : ` scene-node-deck-${deckLayoutMode}`;
        const stackDepth =
          deckLayoutMode === "stack"
            ? carouselDepthForScene(scenes, scene.id, activeSceneId)
            : index;

        return (
          <article
            key={scene.id}
            className={`scene-node${isActive ? " scene-node-active" : ""}${
              isFramed ? " scene-node-framed" : ""
            }${isDragging ? " scene-node-dragging" : ""}${
              isOrphan ? " scene-node-orphan" : ""
            }${deckLayoutClass}`}
            data-testid={`scene-node-${scene.id}`}
            data-scene-id={scene.id}
            data-active={isActive ? "true" : "false"}
            data-framed={isFramed ? "true" : "false"}
            data-deck-layout={deckLayoutMode}
            style={{
              width: scene.width,
              height: scene.height,
              transform: `translate3d(${scene.x}px, ${scene.y}px, 0)`,
              zIndex: isDragging
                ? scenes.length + 1
                : deckLayoutMode === "stack"
                  ? scenes.length - stackDepth
                  : undefined,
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
