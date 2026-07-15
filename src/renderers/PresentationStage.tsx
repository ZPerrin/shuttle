import type { SlideDefinition } from "../slides/types";

type PresentationStageProps = {
  slide?: SlideDefinition;
};

export function PresentationStage({ slide }: PresentationStageProps) {
  if (!slide) {
    return null;
  }

  return (
    <section
      className="presentation-stage"
      role="region"
      aria-label="Presentation stage"
      data-testid="presentation-stage"
      data-slide-id={slide.id}
    >
      {/* The stage is the shipped page: author-supplied content only. Title,
          eyebrow, and body are workbench metadata and never render here. */}
      <div className="presentation-stage-surface">{slide.content}</div>
    </section>
  );
}
