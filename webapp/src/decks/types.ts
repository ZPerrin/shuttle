import type { ViewportTarget } from "../canvas/viewport";
import type { SlideDefinition } from "../slides/types";
import type { DeckOwnership } from "./ownership";

export type DeckMeta = {
  id: string;
  title: string;
  description?: string;
  tags?: string[];
  ownership?: DeckOwnership;
};

export type DeckContent = {
  slides: SlideDefinition[];
  viewportTargets: ViewportTarget[];
  slideRoute: string[];
};

export type Deck = DeckMeta & DeckContent;
