import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { ViewportState } from "./viewport";

export type VisibilityRect = Pick<DOMRect, "top" | "right" | "bottom" | "left" | "width" | "height">;

/**
 * Central viewport-activity policy. An idle card must move 96 screen pixels
 * into view before work starts; an already-live card is allowed another 192
 * pixels before it stops. The wider exit band is deliberate hysteresis: a
 * card sitting on a boundary cannot alternate setup and cleanup as a pan,
 * resize, or layout transition emits neighboring measurements.
 */
export const CANVAS_VISIBILITY_POLICY = {
  enterOverscanPx: 96,
  exitOverscanPx: 192,
} as const;

function isMeasured(rect: VisibilityRect): boolean {
  return rect.width > 0 && rect.height > 0;
}

function intersectsWithOverscan(
  slide: VisibilityRect,
  viewport: VisibilityRect,
  overscan: number,
): boolean {
  return (
    slide.right >= viewport.left - overscan &&
    slide.left <= viewport.right + overscan &&
    slide.bottom >= viewport.top - overscan &&
    slide.top <= viewport.bottom + overscan
  );
}

/**
 * Measure activity in screen coordinates after the canvas plane's transform.
 * This is intentionally not an IntersectionObserver: the transformed plane,
 * collapsed stack occlusion, and deck transitions need one synchronous,
 * centralized geometry decision rather than one observer per slide.
 */
export function nextCanvasVisibility({
  previous,
  slideRect,
  viewportRect,
}: {
  previous: boolean;
  slideRect: VisibilityRect;
  viewportRect: VisibilityRect;
}): boolean {
  // jsdom and an initially 0×0 automation viewport have no trustworthy
  // geometry. Keep the old permissive behavior until a real layout exists.
  if (!isMeasured(slideRect) || !isMeasured(viewportRect)) {
    return true;
  }

  return intersectsWithOverscan(
    slideRect,
    viewportRect,
    previous
      ? CANVAS_VISIBILITY_POLICY.exitOverscanPx
      : CANVAS_VISIBILITY_POLICY.enterOverscanPx,
  );
}

type CanvasSlideVisibilityOptions = {
  rootRef: RefObject<HTMLElement | null>;
  viewport: ViewportState;
  layoutSignature: string;
};

function mapsMatch(first: ReadonlyMap<string, boolean>, second: ReadonlyMap<string, boolean>) {
  if (first.size !== second.size) {
    return false;
  }

  for (const [slideId, isVisible] of first) {
    if (second.get(slideId) !== isVisible) {
      return false;
    }
  }

  return true;
}

/**
 * One canvas-level geometry controller for all mounted slide cards. It samples
 * after layout commits and coalesces external resize/scroll/transition events;
 * it neither mounts nor unmounts slide content.
 */
export function useCanvasSlideVisibility({
  rootRef,
  viewport,
  layoutSignature,
}: CanvasSlideVisibilityOptions): ReadonlyMap<string, boolean> {
  const [visibility, setVisibility] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const visibilityRef = useRef(visibility);
  visibilityRef.current = visibility;

  const frameRef = useRef(0);

  const measure = useCallback(() => {
    frameRef.current = 0;
    const root = rootRef.current;

    if (!root) {
      return;
    }

    const viewportRect = root.getBoundingClientRect();
    const next = new Map<string, boolean>();

    for (const node of root.querySelectorAll<HTMLElement>("[data-slide-id]")) {
      const slideId = node.dataset.slideId;

      if (!slideId) {
        continue;
      }

      next.set(
        slideId,
        nextCanvasVisibility({
          previous: visibilityRef.current.get(slideId) ?? false,
          slideRect: node.getBoundingClientRect(),
          viewportRect,
        }),
      );
    }

    if (!mapsMatch(visibilityRef.current, next)) {
      visibilityRef.current = next;
      setVisibility(next);
    }
  }, [rootRef]);

  const schedule = useCallback(() => {
    if (frameRef.current === 0) {
      frameRef.current = window.requestAnimationFrame(measure);
    }
  }, [measure]);

  useLayoutEffect(() => {
    const root = rootRef.current;

    if (!root) {
      return;
    }

    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(schedule);
    observer?.observe(root);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    root.addEventListener("transitionend", schedule, true);
    root.addEventListener("animationend", schedule, true);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
      root.removeEventListener("transitionend", schedule, true);
      root.removeEventListener("animationend", schedule, true);
      if (frameRef.current !== 0) {
        window.cancelAnimationFrame(frameRef.current);
        frameRef.current = 0;
      }
    };
  }, [rootRef, schedule]);

  // A layout commit needs its visibility result immediately.
  useLayoutEffect(measure, [layoutSignature, measure]);

  // A camera flight commits every frame. Measuring inside that commit forces a
  // synchronous layout per frame, so share one measurement at the next frame.
  useLayoutEffect(schedule, [schedule, viewport.scale, viewport.x, viewport.y]);

  return visibility;
}
