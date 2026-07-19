import type { SlideDefinition } from "../slides/types";
import type { DeckLayoutMode } from "../canvas/deckLayout";
import type { AttentionSnapshot } from "../canvas/attentionField";
import { DomSlideRenderer } from "./DomSlideRenderer";

type SlideRendererProps = {
  slides: SlideDefinition[];
  activeSlideId?: string;
  activeDeckId?: string;
  framedSlideIds?: string[];
  deckLayoutMode?: DeckLayoutMode;
  expandedDeckId?: string | null;
  focusedDeckId?: string | null;
  attention?: AttentionSnapshot;
  settlingDeckId?: string | null;
  onDeckSettleEnd?: (deckId: string) => void;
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
  focusedDeckId,
  attention,
  settlingDeckId,
  onDeckSettleEnd,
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
      focusedDeckId={focusedDeckId}
      attention={attention}
      settlingDeckId={settlingDeckId}
      onDeckSettleEnd={onDeckSettleEnd}
      draggingSlideId={draggingSlideId}
      routedSlideIds={routedSlideIds}
    />
  );
}
