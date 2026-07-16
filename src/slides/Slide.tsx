import type { SlideComponentProps } from "./types";

/**
 * The canvas card: the rendered slide plus a padded margin that gives the
 * pointer something to grab without touching the content. The slide itself
 * is the label a human navigates by; only the id identifies it to tools.
 */
export function Slide({ slide }: SlideComponentProps) {
  return (
    <section className="slide" role="region" aria-label={slide.id}>
      {slide.content ? <div className="slide-content">{slide.content}</div> : null}
    </section>
  );
}
