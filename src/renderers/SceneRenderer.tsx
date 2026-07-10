import type { SceneDefinition } from "../scenes/types";
import type { DeckLayoutMode } from "../workbench/canvasModel";
import { DomSceneRenderer } from "./DomSceneRenderer";

type SceneRendererProps = {
  scenes: SceneDefinition[];
  activeSceneId?: string;
  activeDeckId?: string;
  framedSceneIds?: string[];
  deckLayoutMode?: DeckLayoutMode;
  expandedDeckId?: string | null;
  draggingSceneId?: string;
  routedSceneIds?: string[];
};

export function SceneRenderer({
  scenes,
  activeSceneId,
  activeDeckId,
  framedSceneIds,
  deckLayoutMode = "free",
  expandedDeckId,
  draggingSceneId,
  routedSceneIds,
}: SceneRendererProps) {
  return (
    <DomSceneRenderer
      scenes={scenes}
      activeSceneId={activeSceneId}
      activeDeckId={activeDeckId}
      framedSceneIds={framedSceneIds}
      deckLayoutMode={deckLayoutMode}
      expandedDeckId={expandedDeckId}
      draggingSceneId={draggingSceneId}
      routedSceneIds={routedSceneIds}
    />
  );
}
