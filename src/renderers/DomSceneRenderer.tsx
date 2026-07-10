import { getSceneComponent } from "../scenes/registry";
import type { SceneDefinition } from "../scenes/types";
import { carouselDepthForScene, type DeckLayoutMode } from "../workbench/canvasModel";

type DomSceneRendererProps = {
  scenes: SceneDefinition[];
  activeSceneId?: string;
  activeDeckId?: string;
  framedSceneIds?: string[];
  deckLayoutMode?: DeckLayoutMode;
  expandedDeckId?: string | null;
  draggingSceneId?: string;
  routedSceneIds?: string[];
};

export function DomSceneRenderer({
  scenes,
  activeSceneId,
  activeDeckId,
  framedSceneIds = [],
  deckLayoutMode = "free",
  expandedDeckId,
  draggingSceneId,
  routedSceneIds = [],
}: DomSceneRendererProps) {
  const framedSceneSet = new Set(framedSceneIds);
  const routedSceneSet = new Set(routedSceneIds);
  const scenesByDeck = new Map<string, SceneDefinition[]>();

  for (const scene of scenes) {
    const deckId = scene.deckId ?? "__single-deck__";
    const group = scenesByDeck.get(deckId) ?? [];

    group.push(scene);
    scenesByDeck.set(deckId, group);
  }

  const stackLeadByDeck = new Map(
    Array.from(scenesByDeck, ([deckId, group]) => [
      deckId,
      group.some((scene) => scene.id === draggingSceneId)
        ? draggingSceneId
        : [...group].sort((first, second) => first.x - second.x || first.y - second.y)[0]?.id,
    ]),
  );

  return (
    <>
      {scenes.map((scene, index) => {
        const SceneComponent = getSceneComponent(scene.kind);
        const isActive = scene.id === activeSceneId;
        const isFramed = framedSceneSet.has(scene.id);
        const isDragging = scene.id === draggingSceneId;
        const deckId = scene.deckId ?? "__single-deck__";
        const isActiveDeck = scene.deckId === activeDeckId;
        const deckScenes = scenesByDeck.get(deckId) ?? [scene];
        const stackLeadId = stackLeadByDeck.get(deckId);
        const isStackLead = scene.id === stackLeadId;
        const sceneLayoutMode = scene.deckId
          ? expandedDeckId === scene.deckId
            ? "unstacked"
            : "stack"
          : deckLayoutMode;
        // Framed but off the chain: legible as an orphan at rest.
        const isOrphan = isFramed && !routedSceneSet.has(scene.id);
        const deckLayoutClass =
          sceneLayoutMode === "free" ? "" : ` scene-node-deck-${sceneLayoutMode}`;
        const stackDepth =
          sceneLayoutMode === "stack"
            ? carouselDepthForScene(deckScenes, scene.id, stackLeadId)
            : index;
        const shouldRenderContent = sceneLayoutMode !== "stack" || isStackLead || isDragging;

        return (
          <article
            key={scene.id}
            className={`scene-node${isActive ? " scene-node-active" : ""}${
              isFramed ? " scene-node-framed" : ""
            }${isDragging ? " scene-node-dragging" : ""}${
              isOrphan ? " scene-node-orphan" : ""
            }${isActiveDeck ? " scene-node-deck-active" : ""}${
              isStackLead ? " scene-node-stack-lead" : ""
            }${deckLayoutClass}`}
            data-testid={`scene-node-${scene.id}`}
            data-scene-id={scene.id}
            data-deck-id={scene.deckId}
            data-deck-active={isActiveDeck ? "true" : "false"}
            data-active={isActive ? "true" : "false"}
            data-framed={isFramed ? "true" : "false"}
            data-stack-lead={isStackLead ? "true" : "false"}
            data-deck-layout={sceneLayoutMode}
            data-stack-size={deckScenes.length}
            style={{
              width: scene.width,
              height: scene.height,
              transform: `translate3d(${scene.x}px, ${scene.y}px, 0)`,
              zIndex: isDragging
                ? scenes.length + 1
                : sceneLayoutMode === "stack"
                  ? scenes.length - stackDepth
                  : undefined,
            }}
          >
            {shouldRenderContent ? (
              <>
                {isFramed ? <span className="scene-frame-marker">Frame saved</span> : null}
                <SceneComponent scene={scene} />
              </>
            ) : null}
          </article>
        );
      })}
    </>
  );
}
