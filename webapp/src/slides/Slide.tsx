import type { SlideDefinition } from "./types";

/**
 * The canvas card: the rendered slide plus a padded margin that gives the
 * pointer something to grab without touching the content. The slide itself
 * is the label a human navigates by; `aria-label` prefers the authored
 * `label` and falls back to `id` (a UUID for minted slides) when absent.
 */
export function Slide({ slide }: { slide: SlideDefinition }) {
  return (
    <section className="slide" role="region" aria-label={slide.label ?? slide.id}>
      {slide.content ? <div className="slide-content">{slide.content}</div> : null}
    </section>
  );
}
