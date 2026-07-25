import { createContext, useContext } from "react";

/**
 * The channel a host (dev canvas scene, exported presentation host) offers
 * `DiagramSlide` to start a drill-down run. A context, not a prop: a deck's
 * `content` is a pre-built element (see `slides/types.ts`), so no prop chain
 * can reach it, and threading it through the slide registry would create a
 * registry↔DiagramSlide import cycle.
 */
export type DrilldownContextValue = {
  /** Begin traversal of a bound element's designated run: the raw, ordered
   *  slide ids straight off `data-bound-slides` — unresolved. `DiagramSlide`
   *  only knows its own deck's slides, and P6's cross-deck bindings can name
   *  a foreign one, so resolution happens here, host-side, against the real
   *  census (the dev canvas scene's full composed slide set; the exported
   *  artifact's own materialized `slides`) — an id that resolves nowhere is
   *  dropped there, not here. */
  startRun: (runSlideIds: string[]) => void;
};

/** No-op default: a `DiagramSlide` rendered outside any host (tests, a
 *  storybook-ish usage) never explodes on a bound-element click — the click
 *  is simply inert. */
const noopDrilldownContext: DrilldownContextValue = {
  startRun: () => {},
};

export const DrilldownContext = createContext<DrilldownContextValue>(noopDrilldownContext);

export function useDrilldown(): DrilldownContextValue {
  return useContext(DrilldownContext);
}
