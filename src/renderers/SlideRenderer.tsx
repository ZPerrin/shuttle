import type { SlideDefinition } from "../slides/types";
import type { DeckLayoutMode } from "../workbench/canvasModel";
import { DomSlideRenderer } from "./DomSlideRenderer";

type SlideRendererProps = {
  slides: SlideDefinition[];
  activeSlideId?: string;
  activeDeckId?: string;
  framedSlideIds?: string[];
  deckLayoutMode?: DeckLayoutMode;
  expandedDeckId?: string | null;
  draggingSlideId?: string;
  routedSlideIds?: string[];
};

export function SlideRenderer({
  slides,
  activeSlideId,
  activeDeckId,
  framedSlideIds,
  deckLayoutMode = "free",
  expandedDeckId,
  draggingSlideId,
  routedSlideIds,
}: SlideRendererProps) {
  return (
    <DomSlideRenderer
      slides={slides}
      activeSlideId={activeSlideId}
      activeDeckId={activeDeckId}
      framedSlideIds={framedSlideIds}
      deckLayoutMode={deckLayoutMode}
      expandedDeckId={expandedDeckId}
      draggingSlideId={draggingSlideId}
      routedSlideIds={routedSlideIds}
    />
  );
}
