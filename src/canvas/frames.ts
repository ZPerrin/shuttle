import type { ViewportTarget, Size } from "./viewport";
import { FRAME_FIT_PADDING, viewportTargetForSlideFrame } from "./projection";
import type { Deck } from "../decks/types";
import type { SlideDefinition } from "../slides/types";

export type ViewportFrame = {
  id: string;
  slideId: string;
  label: string;
  target: ViewportTarget;
};

function numberCode(input: number): string {
  return input.toString().padStart(3, "0");
}

function titleCase(input: string): string {
  return input.replace(/\b\w/g, (character) => character.toUpperCase());
}

function frameLabelForSlide(
  slide: Pick<SlideDefinition, "id">,
  frameNumber: number,
): string {
  return `${titleCase(slide.id)} frame ${numberCode(frameNumber)}`;
}

export function framesForSlides(
  frames: ViewportFrame[],
  slidesById: Map<string, SlideDefinition>,
  size: Size,
): ViewportFrame[] {
  return frames.map((frame) => {
    const slide = slidesById.get(frame.slideId);

    if (!slide) {
      return frame;
    }

    const target = viewportTargetForSlideFrame({
      slide,
      viewportSize: size,
      padding: FRAME_FIT_PADDING,
    });

    return {
      ...frame,
      target: {
        ...target,
        id: frame.id,
      },
    };
  });
}

export function framesForDeck(deck: Deck): ViewportFrame[] {
  const targetsById = new Map(deck.viewportTargets.map((target) => [target.id, target]));
  // The deck's declared route drives frame order; targets it does not
  // mention keep their own order at the end.
  const routedIds = deck.slideRoute.filter((slideId) => targetsById.has(slideId));
  const unroutedIds = deck.viewportTargets
    .map((target) => target.id)
    .filter((slideId) => !routedIds.includes(slideId));

  return [...routedIds, ...unroutedIds].map((slideId) => {
    const target = targetsById.get(slideId)!;
    const slide = deck.slides.find((candidate) => candidate.id === slideId);
    const frameId = `${slideId}-frame-001`;

    return {
      id: frameId,
      slideId,
      label: slide ? frameLabelForSlide(slide, 1) : `${slideId} frame 001`,
      target: {
        ...target,
        id: frameId,
      },
    };
  });
}
