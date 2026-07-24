// clientPointInLayout/descendantRectInLayout/LayoutRect and the
// stopPropagation micro-helper now live in the dependency-free leaf
// (src/lib/dom.ts) alongside their other duplicated siblings; re-exported
// here so the-lab decks and chrome consumers keep their existing import path.
export { clientPointInLayout, descendantRectInLayout, type LayoutRect } from "../lib/dom";
import { stopPropagation } from "../lib/dom";

/**
 * Keep the canvas pan/zoom gestures from hijacking the testbed's own controls.
 * Applied to the interactive elements (cards, tabs, sliders, tune tabs) — not
 * the pane background, so empty areas still let the canvas scene be dragged.
 */
export const fenceGesture = stopPropagation;
