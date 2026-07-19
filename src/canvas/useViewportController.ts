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
import { reducedMotionActive } from "./motion";
import { easeFromCss } from "./motionCurves";
import { tokens } from "../styles/tokens";

const ZOOM_FACTOR = 1.15;

/**
 * The viewport flight's fixed duration and easing, parsed from the motion
 * tokens so the CSS vars and the JS clock cannot drift. Exported so anything
 * that must ride the same clock reads one source of truth.
 */
export const FLIGHT_DURATION_MS = parseFloat(tokens.motion.flightDuration);

/**
 * CSS equivalent of {@link easeInOutCubic}. A single cubic-bezier cannot
 * reproduce a piecewise cubic exactly, so this is the standard closest fit for
 * ease-in-out-cubic (easings.net) — visually indistinguishable across the
 * flight duration. Re-exported from the motion token that owns the value.
 */
export const FLIGHT_EASING_CSS = tokens.motion.flightEase;

export type ZoomDirection = "in" | "out";

export function computeZoomScale(currentScale: number, direction: ZoomDirection): number {
  const nextScale = direction === "in" ? currentScale * ZOOM_FACTOR : currentScale / ZOOM_FACTOR;

  return Math.round(nextScale * 10_000) / 10_000;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** A named duration+curve pair a flight can run on. */
export type FlightTempo = {
  durationMs: number;
  ease: (t: number) => number;
};

export const FLIGHT_TEMPO: FlightTempo = {
  durationMs: FLIGHT_DURATION_MS,
  ease: easeInOutCubic,
};

/**
 * The card-layout tempo, for flights coupled to a layout transition (deck
 * hops): camera and CSS card glide must run the SAME duration and curve, or
 * the tracked slide's on-screen path is the sum of two mismatched easings and
 * reads as jitter.
 */
export const GLIDE_TEMPO: FlightTempo = {
  durationMs: parseFloat(tokens.motion.glideDuration),
  ease: easeFromCss(tokens.motion.glideEase),
};

export type FocusOptions = {
  /** Land in one step, skipping the viewport flight (used for address restores). */
  immediate?: boolean;
  /** Run the flight on a different tempo (default: FLIGHT_TEMPO). */
  tempo?: FlightTempo;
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
    (viewportAt: (t: number) => ViewportState, tempo: FlightTempo = FLIGHT_TEMPO) => {
      cancelFlight();

      if (reducedMotionActive() || typeof requestAnimationFrame !== "function") {
        applyViewport(viewportAt(1));
        return;
      }

      let startTime: number | null = null;
      const step = (now: number) => {
        startTime ??= now;
        const progress = Math.min(1, (now - startTime) / tempo.durationMs);

        applyViewport(viewportAt(tempo.ease(progress)));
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

        startFlight(
          (t) =>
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
          options?.tempo,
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
