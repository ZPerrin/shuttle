import { useMemo, useState } from "react";
import {
  focusCameraTarget,
  panViewport,
  resetViewport,
  zoomAtPoint,
  type CameraTarget,
  type Point,
  type Size,
  type ViewportState,
} from "./viewport";

const ZOOM_FACTOR = 1.15;

export function computeZoomScale(currentScale: number, direction: number): number {
  const nextScale = direction >= 0 ? currentScale * ZOOM_FACTOR : currentScale / ZOOM_FACTOR;

  return Math.round(nextScale * 10_000) / 10_000;
}

export type ViewportActions = {
  pan: (delta: { dx: number; dy: number }) => void;
  zoom: (direction: number, point: Point) => void;
  zoomToScale: (nextScale: number, point: Point) => void;
  reset: () => void;
  focus: (target: CameraTarget, size: Size) => void;
};

export function useViewportController(initialViewport: ViewportState = resetViewport()) {
  const [viewport, setViewport] = useState<ViewportState>(initialViewport);

  const actions = useMemo<ViewportActions>(
    () => ({
      pan(delta) {
        setViewport((current) => panViewport(current, delta));
      },
      zoom(direction, point) {
        setViewport((current) =>
          zoomAtPoint(current, {
            point,
            nextScale: computeZoomScale(current.scale, direction),
          }),
        );
      },
      zoomToScale(nextScale, point) {
        setViewport((current) => zoomAtPoint(current, { point, nextScale }));
      },
      reset() {
        setViewport(resetViewport());
      },
      focus(target, size) {
        setViewport(focusCameraTarget(target, size));
      },
    }),
    [],
  );

  return {
    viewport,
    actions,
    setViewportImmediately: setViewport,
  };
}
