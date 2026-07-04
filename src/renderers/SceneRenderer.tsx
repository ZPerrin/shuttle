import type { SceneDefinition } from "../scenes/types";
import { DomSceneRenderer } from "./DomSceneRenderer";

type SceneRendererProps = {
  scenes: SceneDefinition[];
};

export function SceneRenderer({ scenes }: SceneRendererProps) {
  return <DomSceneRenderer scenes={scenes} />;
}
