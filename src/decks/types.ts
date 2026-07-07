import type { CameraTarget } from "../canvas/viewport";
import type { SceneDefinition } from "../scenes/types";

export type DeckMeta = {
  id: string;
  title: string;
  description?: string;
  tags?: string[];
};

export type DeckContent = {
  scenes: SceneDefinition[];
  cameraTargets: CameraTarget[];
  route: string[];
};

export type Deck = DeckMeta & DeckContent;
