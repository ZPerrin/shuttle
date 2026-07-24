import type { ChromeLayoutState } from "./chromeLayout";

/**
 * appChromeLayout — the APP's chrome arrangement as data (the test bench
 * keeps its own in ChromeLabSlide). Item ids resolve against AppChrome's
 * registry at
 * render time; a layout id with no registry entry (export while unavailable)
 * simply doesn't render, so the arrangement never needs to know availability.
 */

/** Every item id the app chrome can hold — the vocabulary a stored layout is
 *  validated against (chromeLayoutStore). */
export const APP_CHROME_ITEM_IDS = [
  "settings",
  "command",
  "export",
  "arrange",
  "cluster",
  "map",
  "search",
] as const;

/** Drag thresholds and feedback, knob for knob the promoted prototype A set —
 *  layout-space constants, deliberately beside the layout data rather than CSS
 *  (resolveDrop consumes them as numbers). */
export const APP_DRAG_THRESHOLDS = { edgeSnapPx: 48, joinGapPx: 64 } as const;
export const APP_SNAP_BACK_MS = 200;

/** The close set-down, promoted alongside the token contract's --chr-close-ms
 *  (ChromeShelf/ChromeStripRail take it as a number). */
export const APP_CLOSE_MS = 240;
export const APP_OPEN_MS = 240;
export const APP_OPEN_EASE = "ease-out";

/** The baseline arrangement (operator-set 2026-07-22): one ride-along strip per
 *  edge — the surfaces (command / export / map / search) on the right, the
 *  authoring controls (settings / arrange) on the left, and the display cluster
 *  centred on the bottom. Offsets are cleaned from the live drag positions to
 *  intentional fractions. `Reset chrome layout` restores exactly this. */
export function defaultAppChromeLayout(): ChromeLayoutState {
  return {
    rails: [
      {
        id: "right-strip",
        edge: "right",
        mode: "strip",
        offset: 0.32,
        itemIds: ["command", "export", "map", "search"],
      },
      {
        id: "left-strip",
        edge: "left",
        mode: "strip",
        offset: 0.42,
        itemIds: ["settings", "arrange"],
      },
      {
        id: "bottom-strip",
        edge: "bottom",
        mode: "strip",
        offset: 0.44,
        itemIds: ["cluster"],
      },
    ],
  };
}
