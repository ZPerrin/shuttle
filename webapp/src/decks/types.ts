import type { ViewportTarget } from "../canvas/viewport";
import type { SlideDefinition } from "../slides/types";

export type DeckMeta = {
  id: string;
  title: string;
  description?: string;
  tags?: string[];
};

export type DeckContent = {
  slides: SlideDefinition[];
  viewportTargets: ViewportTarget[];
  slideRoute: string[];
};

export type Deck = DeckMeta & DeckContent;
