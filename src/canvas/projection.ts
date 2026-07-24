import {
  clampScale,
  focusViewportTarget,
  type ViewportTarget,
  type Point,
  type Size,
  type ViewportState,
} from "./viewport";
import type { SlideDefinition } from "../slides/types";

type ScreenPointToCanvasPointOptions = {
  viewport: ViewportState;
  point: Point;
};

type ViewportTargetForSlideFrameOptions = {
  slide: SlideDefinition;
  viewportSize: Size;
  padding?: number;
};

type ViewportForSlideAtScaleOptions = {
  slide: SlideDefinition;
  viewportSize: Size;
  scale: number;
};

type ViewportTargetForSlidesOptions = {
  slides: SlideDefinition[];
  viewportSize: Size;
  id: string;
  padding?: number;
};

type SlideAtScreenPointOptions = {
  slides: SlideDefinition[];
  viewport: ViewportState;
  point: Point;
};

// Standard breathing room around a framed slide. Every real call site passes
// padding explicitly; these name the two values actually in use so the
// (previously unused) default can't silently drift from them.
export const FRAME_FIT_PADDING = 64;
export const FRAME_FIT_PADDING_WIDE = 72;

export function screenPointToCanvasPoint({ viewport, point }: ScreenPointToCanvasPointOptions): Point {
  return {
    x: Math.round(((point.x - viewport.x) / viewport.scale) * 100) / 100,
    y: Math.round(((point.y - viewport.y) / viewport.scale) * 100) / 100,
  };
}

export function viewportTargetForSlideFrame({
  slide,
  viewportSize,
  padding = FRAME_FIT_PADDING,
}: ViewportTargetForSlideFrameOptions): ViewportTarget {
  const availableWidth = Math.max(1, viewportSize.width - padding * 2);
  const availableHeight = Math.max(1, viewportSize.height - padding * 2);
  const scale = clampScale(Math.min(availableWidth / slide.width, availableHeight / slide.height));

  return {
    id: `${slide.id}-frame`,
    x: slide.x + slide.width / 2,
    y: slide.y + slide.height / 2,
    scale,
  };
}

export function viewportForSlideAtScale({
  slide,
  viewportSize,
  scale,
}: ViewportForSlideAtScaleOptions): ViewportState {
  return focusViewportTarget(
    {
      id: `${slide.id}-viewport`,
      x: slide.x + slide.width / 2,
      y: slide.y + slide.height / 2,
      scale,
    },
    viewportSize,
  );
}

export function viewportTargetForSlides({
  slides,
  viewportSize,
  id,
  padding = 64,
}: ViewportTargetForSlidesOptions): ViewportTarget {
  if (slides.length === 0) {
    return {
      id,
      x: 0,
      y: 0,
      scale: 1,
    };
  }

  const minX = Math.min(...slides.map((slide) => slide.x));
  const minY = Math.min(...slides.map((slide) => slide.y));
  const maxX = Math.max(...slides.map((slide) => slide.x + slide.width));
  const maxY = Math.max(...slides.map((slide) => slide.y + slide.height));
  const boundsWidth = Math.max(1, maxX - minX);
  const boundsHeight = Math.max(1, maxY - minY);
  const availableWidth = Math.max(1, viewportSize.width - padding * 2);
  const availableHeight = Math.max(1, viewportSize.height - padding * 2);

  return {
    id,
    x: minX + boundsWidth / 2,
    y: minY + boundsHeight / 2,
    scale: clampScale(Math.min(availableWidth / boundsWidth, availableHeight / boundsHeight)),
  };
}

export function slideAtScreenPoint({
  slides,
  viewport,
  point,
}: SlideAtScreenPointOptions): SlideDefinition | undefined {
  const canvasPoint = screenPointToCanvasPoint({ viewport, point });

  return [...slides].reverse().find((slide) => {
    return (
      canvasPoint.x >= slide.x &&
      canvasPoint.x <= slide.x + slide.width &&
      canvasPoint.y >= slide.y &&
      canvasPoint.y <= slide.y + slide.height
    );
  });
}

/**
 * One frame-shaped viewport target per slide. Not to be confused with
 * viewportTargetForSlides, which frames the whole set in a single target.
 */
export function viewportTargetsForEachSlide(
  slides: SlideDefinition[],
  size: Size,
): ViewportTarget[] {
  return slides.map((slide) => {
    const target = viewportTargetForSlideFrame({
      slide,
      viewportSize: size,
      padding: 64,
    });

    return {
      ...target,
      id: slide.id,
    };
  });
}

function slideCenter(slide: SlideDefinition): Point {
  return {
    x: slide.x + slide.width / 2,
    y: slide.y + slide.height / 2,
  };
}

/**
 * Keep a slide's on-screen position fixed across a re-layout: translate the
 * viewport so the slide's new canvas center lands on the same screen point
 * its old center occupied. Scale never changes.
 */
export function viewportPreservingSlidePosition({
  beforeSlide,
  afterSlide,
  viewport,
}: {
  beforeSlide?: SlideDefinition;
  afterSlide?: SlideDefinition;
  viewport: { x: number; y: number; scale: number };
}) {
  if (!beforeSlide || !afterSlide) {
    return viewport;
  }

  const beforeCenter = slideCenter(beforeSlide);
  const afterCenter = slideCenter(afterSlide);
  const screenPoint = {
    x: viewport.x + beforeCenter.x * viewport.scale,
    y: viewport.y + beforeCenter.y * viewport.scale,
  };

  return {
    x: screenPoint.x - afterCenter.x * viewport.scale,
    y: screenPoint.y - afterCenter.y * viewport.scale,
    scale: viewport.scale,
  };
}
