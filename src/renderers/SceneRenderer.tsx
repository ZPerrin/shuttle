import type { SceneDefinition } from "../scenes/types";
import { DomSceneRenderer } from "./DomSceneRenderer";

type SceneRendererProps = {
  scenes: SceneDefinition[];
  activeSceneId?: string;
  framedSceneIds?: string[];
};

export function SceneRenderer({ scenes, activeSceneId, framedSceneIds }: SceneRendererProps) {
  return (
    <DomSceneRenderer
      scenes={scenes}
      activeSceneId={activeSceneId}
      framedSceneIds={framedSceneIds}
    />
  );
}
