import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  clampScale,
  focusViewportTarget,
  panViewport,
  resetViewport,
  zoomAtPoint,
  type ViewportTarget,
  type Point,
  type Size,
  type ViewportState,
} from "./viewport";
import { motionReduced } from "./motion";

const ZOOM_FACTOR = 1.15;

/**
 * The viewport flight's fixed duration and easing. Exported so anything that
 * must ride the same motion clock (the gaze blob's position glide) reads from
 * one source of truth rather than re-guessing the numbers.
 */
export const FLIGHT_DURATION_MS = 480;

/**
 * CSS equivalent of {@link easeInOutCubic}. A single cubic-bezier cannot
 * reproduce a piecewise cubic exactly, so this is the standard closest fit for
 * ease-in-out-cubic (easings.net) — visually indistinguishable across 480ms.
 */
export const FLIGHT_EASING_CSS = "cubic-bezier(0.65, 0, 0.35, 1)";

export type ZoomDirection = "in" | "out";

export function computeZoomScale(currentScale: number, direction: ZoomDirection): number {
  const nextScale = direction === "in" ? currentScale * ZOOM_FACTOR : currentScale / ZOOM_FACTOR;

  return Math.round(nextScale * 10_000) / 10_000;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function prefersReducedMotion(): boolean {
  return (
    (typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches) ||
    motionReduced()
  );
}

export type FocusOptions = {
  /** Land in one step, skipping the viewport flight (used for address restores). */
  immediate?: boolean;
};

export type ViewportActions = {
  pan: (delta: { dx: number; dy: number }) => void;
  zoom: (direction: ZoomDirection, point: Point) => void;
  zoomToScale: (nextScale: number, point: Point) => void;
  /** Animated zoom that keeps the given screen point anchored while scaling. */
  flyToScale: (nextScale: number, point: Point) => void;
  reset: () => void;
  focus: (target: ViewportTarget, size: Size, options?: FocusOptions) => void;
};

export function useViewportController(initialViewport: ViewportState = resetViewport()) {
  const [viewport, setViewport] = useState<ViewportState>(initialViewport);
  const viewportRef = useRef(viewport);
  const flightFrameRef = useRef<number | null>(null);

  const applyViewport = useCallback((next: ViewportState) => {
    viewportRef.current = next;
    setViewport(next);
  }, []);

  const cancelFlight = useCallback(() => {
    if (flightFrameRef.current !== null) {
      cancelAnimationFrame(flightFrameRef.current);
      flightFrameRef.current = null;
    }
  }, []);

  useEffect(() => cancelFlight, [cancelFlight]);

  /**
   * Run an eased viewport flight, asking `viewportAt` for the frame at eased
   * progress t in [0, 1]. Gestures and immediate sets cancel the flight.
   */
  const startFlight = useCallback(
    (viewportAt: (t: number) => ViewportState) => {
      cancelFlight();

      if (prefersReducedMotion() || typeof requestAnimationFrame !== "function") {
        applyViewport(viewportAt(1));
        return;
      }

      let startTime: number | null = null;
      const step = (now: number) => {
        startTime ??= now;
        const progress = Math.min(1, (now - startTime) / FLIGHT_DURATION_MS);

        applyViewport(viewportAt(easeInOutCubic(progress)));
        flightFrameRef.current = progress < 1 ? requestAnimationFrame(step) : null;
      };

      flightFrameRef.current = requestAnimationFrame(step);
    },
    [applyViewport, cancelFlight],
  );

  const setViewportImmediately = useCallback(
    (next: ViewportState) => {
      cancelFlight();
      applyViewport(next);
    },
    [applyViewport, cancelFlight],
  );

  const actions = useMemo<ViewportActions>(
    () => ({
      pan(delta) {
        cancelFlight();
        applyViewport(panViewport(viewportRef.current, delta));
      },
      zoom(direction, point) {
        cancelFlight();
        applyViewport(
          zoomAtPoint(viewportRef.current, {
            point,
            nextScale: computeZoomScale(viewportRef.current.scale, direction),
          }),
        );
      },
      zoomToScale(nextScale, point) {
        cancelFlight();
        applyViewport(zoomAtPoint(viewportRef.current, { point, nextScale }));
      },
      flyToScale(nextScale, point) {
        const start = viewportRef.current;
        const targetScale = clampScale(nextScale);

        startFlight((t) =>
          zoomAtPoint(start, {
            point,
            // Interpolate scale geometrically so the zoom feels linear.
            nextScale: t >= 1 ? targetScale : start.scale * Math.pow(targetScale / start.scale, t),
          }),
        );
      },
      reset() {
        cancelFlight();
        applyViewport(resetViewport());
      },
      focus(target, size, options) {
        const destination = focusViewportTarget(target, size);

        if (options?.immediate) {
          setViewportImmediately(destination);
          return;
        }

        const start = viewportRef.current;
        const startCenter = {
          x: (size.width / 2 - start.x) / start.scale,
          y: (size.height / 2 - start.y) / start.scale,
        };
        const targetScale = clampScale(target.scale);

        startFlight((t) =>
          t >= 1
            ? destination
            : focusViewportTarget(
                {
                  id: target.id,
                  x: startCenter.x + (target.x - startCenter.x) * t,
                  y: startCenter.y + (target.y - startCenter.y) * t,
                  scale: start.scale * Math.pow(targetScale / start.scale, t),
                },
                size,
              ),
        );
      },
    }),
    [applyViewport, cancelFlight, setViewportImmediately, startFlight],
  );

  return {
    viewport,
    actions,
    setViewportImmediately,
  };
}
