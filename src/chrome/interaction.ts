import type { MouseEvent, PointerEvent } from "react";

type ClientPoint = { x: number; y: number };

type LayoutElement = Pick<
  HTMLElement,
  | "clientWidth"
  | "clientHeight"
  | "clientLeft"
  | "clientTop"
  | "offsetWidth"
  | "offsetHeight"
  | "getBoundingClientRect"
>;

export type LayoutRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Project a viewport pointer into an element's unscaled layout coordinates. */
export function clientPointInLayout(element: LayoutElement, point: ClientPoint): ClientPoint {
  const rect = element.getBoundingClientRect();
  const scaleX = rect.width > 0 ? element.offsetWidth / rect.width : 1;
  const scaleY = rect.height > 0 ? element.offsetHeight / rect.height : 1;

  return {
    x: (point.x - rect.left) * scaleX - element.clientLeft,
    y: (point.y - rect.top) * scaleY - element.clientTop,
  };
}

/** Measure a descendant rect in its root's unscaled layout coordinates. */
export function descendantRectInLayout(
  root: LayoutElement,
  descendant: Pick<HTMLElement, "getBoundingClientRect">,
): LayoutRect {
  const rootRect = root.getBoundingClientRect();
  const rect = descendant.getBoundingClientRect();
  const scaleX = rootRect.width > 0 ? root.offsetWidth / rootRect.width : 1;
  const scaleY = rootRect.height > 0 ? root.offsetHeight / rootRect.height : 1;

  return {
    x: (rect.left - rootRect.left) * scaleX - root.clientLeft,
    y: (rect.top - rootRect.top) * scaleY - root.clientTop,
    width: rect.width * scaleX,
    height: rect.height * scaleY,
  };
}

/**
 * Keep the canvas pan/zoom gestures from hijacking the testbed's own controls.
 * Applied to the interactive elements (cards, tabs, sliders, tune tabs) — not
 * the pane background, so empty areas still let the canvas scene be dragged.
 */
export function fenceGesture(event: PointerEvent | MouseEvent) {
  event.stopPropagation();
}
