import type { SlideDefinition } from "../slides/types";

type PresentationSceneProps = {
  slide?: SlideDefinition;
};

export function PresentationScene({ slide }: PresentationSceneProps) {
  if (!slide) {
    return null;
  }

  return (
    <section
      className="presentation-scene"
      role="region"
      aria-label="Presentation scene"
      data-testid="presentation-scene"
      data-slide-id={slide.id}
    >
      {/* The presentation scene is the shipped page: author-supplied content only. Title,
          eyebrow, and body are workbench metadata and never render here. */}
      <div className="presentation-scene-surface">{slide.content}</div>
    </section>
  );
}
