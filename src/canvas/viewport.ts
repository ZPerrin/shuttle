export type ViewportState = {
  x: number;
  y: number;
  scale: number;
};

export type Point = {
  x: number;
  y: number;
};

export type Size = {
  width: number;
  height: number;
};

export type ViewportTarget = {
  id: string;
  x: number;
  y: number;
  scale: number;
};

type PanDelta = {
  dx: number;
  dy: number;
};

type ZoomAtPointOptions = {
  point: Point;
  nextScale: number;
};

// Low enough that a whole deck can fit in view on small windows.
export const MIN_SCALE = 0.1;
export const MAX_SCALE = 4;
export const DEFAULT_VIEWPORT: ViewportState = { x: 0, y: 0, scale: 1 };

export function clampScale(input: number): number {
  const rounded = Math.round(input * 10_000) / 10_000;

  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, rounded));
}

export function resetViewport(): ViewportState {
  return { ...DEFAULT_VIEWPORT };
}

export function panViewport(viewport: ViewportState, delta: PanDelta): ViewportState {
  return {
    x: viewport.x + delta.dx,
    y: viewport.y + delta.dy,
    scale: viewport.scale,
  };
}

export function zoomAtPoint(
  viewport: ViewportState,
  { point, nextScale }: ZoomAtPointOptions,
): ViewportState {
  const scale = clampScale(nextScale);
  const worldX = (point.x - viewport.x) / viewport.scale;
  const worldY = (point.y - viewport.y) / viewport.scale;

  return {
    x: point.x - worldX * scale,
    y: point.y - worldY * scale,
    scale,
  };
}

export function focusViewportTarget(target: ViewportTarget, size: Size): ViewportState {
  const scale = clampScale(target.scale);

  return {
    x: size.width / 2 - target.x * scale,
    y: size.height / 2 - target.y * scale,
    scale,
  };
}
