import type { SceneDefinition } from "../scenes/types";
import type { DeckLayoutMode } from "../workbench/canvasModel";
import { DomSceneRenderer } from "./DomSceneRenderer";

type SceneRendererProps = {
  scenes: SceneDefinition[];
  activeSceneId?: string;
  framedSceneIds?: string[];
  deckLayoutMode?: DeckLayoutMode;
};

export function SceneRenderer({
  scenes,
  activeSceneId,
  framedSceneIds,
  deckLayoutMode = "free",
}: SceneRendererProps) {
  return (
    <DomSceneRenderer
      scenes={scenes}
      activeSceneId={activeSceneId}
      framedSceneIds={framedSceneIds}
      deckLayoutMode={deckLayoutMode}
    />
  );
}
