import type { CameraTarget } from "../canvas/viewport";
import type { SlideDefinition } from "../slides/types";

export type DeckMeta = {
  id: string;
  title: string;
  description?: string;
  tags?: string[];
};

export type DeckContent = {
  slides: SlideDefinition[];
  cameraTargets: CameraTarget[];
  route: string[];
};

export type Deck = DeckMeta & DeckContent;
