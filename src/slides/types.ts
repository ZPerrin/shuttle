import type { ReactNode } from "react";

export type SlideDefinition = {
  id: string;
  /** Source deck in the composed canvas scene. Authored deck files may omit it. */
  deckId?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Search-only copy for content rendered inside custom slide components. */
  searchText?: string;
  /** Human-facing `aria-label`; falls back to `id` (a UUID for minted slides) when absent. */
  label?: string;
  content?: ReactNode;
};

/**
 * The shape a deck author hands to `composeCanvasScene`: everything a
 * `SlideDefinition` carries except `deckId`, which the canvas-scene composer
 * injects (`src/decks/canvasScene.ts`) — authored decks never set it themselves.
 */
export type AuthoredSlide = Omit<SlideDefinition, "deckId">;
