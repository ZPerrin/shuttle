import type { CSSProperties } from "react";
import { Slide } from "../slides/Slide";
import type { SlideDefinition } from "../slides/types";
import { carouselDepthForSlide, type DeckLayoutMode } from "../canvas/deckLayout";

type DomSlideRendererProps = {
  slides: SlideDefinition[];
  activeSlideId?: string;
  activeDeckId?: string;
  framedSlideIds?: string[];
  deckLayoutMode?: DeckLayoutMode;
  expandedDeckId?: string | null;
  focusedDeckId?: string | null;
  settlingDeckId?: string | null;
  onDeckSettleEnd?: (deckId: string) => void;
  draggingSlideId?: string;
  routedSlideIds?: string[];
};

export function DomSlideRenderer({
  slides,
  activeSlideId,
  activeDeckId,
  framedSlideIds = [],
  deckLayoutMode = "free",
  expandedDeckId,
  focusedDeckId,
  settlingDeckId,
  onDeckSettleEnd,
  draggingSlideId,
  routedSlideIds = [],
}: DomSlideRendererProps) {
  const framedSlideSet = new Set(framedSlideIds);
  const routedSlideSet = new Set(routedSlideIds);
  const slidesByDeck = new Map<string, SlideDefinition[]>();

  for (const slide of slides) {
    const deckId = slide.deckId ?? "__single-deck__";
    const group = slidesByDeck.get(deckId) ?? [];

    group.push(slide);
    slidesByDeck.set(deckId, group);
  }

  const stackLeadByDeck = new Map(
    Array.from(slidesByDeck, ([deckId, group]) => [
      deckId,
      group.some((slide) => slide.id === draggingSlideId)
        ? draggingSlideId
        : [...group].sort((first, second) => first.x - second.x || first.y - second.y)[0]?.id,
    ]),
  );

  return (
    <>
      {slides.map((slide, index) => {
        const isActive = slide.id === activeSlideId;
        const isFramed = framedSlideSet.has(slide.id);
        const isDragging = slide.id === draggingSlideId;
        const deckId = slide.deckId ?? "__single-deck__";
        const isActiveDeck = slide.deckId === activeDeckId;
        const isDeckFocused = Boolean(slide.deckId) && slide.deckId === focusedDeckId;
        const isDeckSettling = Boolean(slide.deckId) && slide.deckId === settlingDeckId;
        const deckSlides = slidesByDeck.get(deckId) ?? [slide];
        const stackLeadId = stackLeadByDeck.get(deckId);
        const isStackLead = slide.id === stackLeadId;
        const slideLayoutMode = slide.deckId
          ? expandedDeckId === slide.deckId
            ? "unstacked"
            : "stack"
          : deckLayoutMode;
        // Framed but off the chain: legible as an orphan at rest.
        const isOrphan = isFramed && !routedSlideSet.has(slide.id);
        const deckLayoutClass =
          slideLayoutMode === "free" ? "" : ` slide-node-deck-${slideLayoutMode}`;
        const stackDepth =
          slideLayoutMode === "stack"
            ? carouselDepthForSlide(deckSlides, slide.id, stackLeadId)
            : index;
        const shouldRenderContent = slideLayoutMode !== "stack" || isStackLead || isDragging;
        const nodeStyle: CSSProperties = {
          width: slide.width,
          height: slide.height,
          transform: `translate3d(${slide.x}px, ${slide.y}px, 0)`,
          zIndex: isDragging
            ? slides.length + 1
            : slideLayoutMode === "stack"
              ? slides.length - stackDepth
              : undefined,
        };

        return (
          <article
            key={slide.id}
            className={`slide-node${isActive ? " slide-node-active" : ""}${
              isFramed ? " slide-node-framed" : ""
            }${isDragging ? " slide-node-dragging" : ""}${
              isOrphan ? " slide-node-orphan" : ""
            }${isActiveDeck ? " slide-node-deck-active" : ""}${
              isStackLead ? " slide-node-stack-lead" : ""
            }${deckLayoutClass}`}
            data-testid={`slide-node-${slide.id}`}
            data-slide-id={slide.id}
            data-deck-id={slide.deckId}
            data-deck-active={isActiveDeck ? "true" : "false"}
            data-active={isActive ? "true" : "false"}
            data-framed={isFramed ? "true" : "false"}
            data-stack-lead={isStackLead ? "true" : "false"}
            data-deck-layout={slideLayoutMode}
            data-stack-size={deckSlides.length}
            data-deck-focused={isDeckFocused ? "true" : undefined}
            data-deck-expanding={isDeckSettling ? "true" : undefined}
            onAnimationEnd={
              isDeckSettling && slide.deckId
                ? () => onDeckSettleEnd?.(slide.deckId as string)
                : undefined
            }
            style={nodeStyle}
          >
            {shouldRenderContent ? (
              <Slide slide={slide} />
            ) : null}
          </article>
        );
      })}
    </>
  );
}
