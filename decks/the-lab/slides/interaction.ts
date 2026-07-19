import type { MouseEvent, PointerEvent } from "react";

/**
 * Keep the canvas pan/zoom gestures from hijacking the testbed's own controls.
 * Applied to the interactive elements (cards, tabs, sliders, tune tabs) — not
 * the pane background, so empty areas still let the canvas scene be dragged.
 */
export function fenceGesture(event: PointerEvent | MouseEvent) {
  event.stopPropagation();
}
