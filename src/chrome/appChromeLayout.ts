import type { ChromeLayoutState } from "./chromeLayout";

/**
 * appChromeLayout — the APP's chrome arrangement as data (the bench keeps its
 * own in ChromeLabSlide). Item ids resolve against AppChrome's registry at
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
  "readout",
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

/** Mirrors the pre-graduation chrome, rail for rail: the settings-mark /
 *  command / export bank flush at the bottom-left, the arrange glyphs and the
 *  display cluster on their own bottom rails toward the right (their own rails
 *  so the gaps between them stay REAL dockable space — the same reasoning as
 *  the bench's cluster split), and readout/search on the right edge at the
 *  rail default (30% down). Offsets are data — tune against the live rail. */
export function defaultAppChromeLayout(): ChromeLayoutState {
  return {
    rails: [
      {
        id: "bottom-bank",
        edge: "bottom",
        mode: "bank",
        offset: null,
        itemIds: ["settings", "command", "export"],
      },
      {
        id: "bottom-arrange",
        edge: "bottom",
        mode: "bank",
        offset: 0.52,
        itemIds: ["arrange"],
      },
      {
        id: "bottom-cluster",
        edge: "bottom",
        mode: "bank",
        offset: 0.78,
        itemIds: ["cluster"],
      },
      {
        id: "right-rail",
        edge: "right",
        mode: "bank",
        offset: null,
        itemIds: ["readout", "search"],
      },
    ],
  };
}
