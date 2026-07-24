/**
 * chromeTypes — the shared type vocabulary for the chrome system, factored out
 * of ChromeSystem.tsx so the pure modules (chromeLayout, chromeDrag, and the
 * drag controller) depend on data shapes, not the component file. ChromeSystem
 * re-exports these so existing consumer imports keep compiling unchanged.
 */

import type { ReactNode } from "react";

export type ChromeEdge = "top" | "bottom" | "left" | "right";
export type ChromeRailMode = "bank" | "strip";

/** A shelf's PREFERRED panel size (CSS lengths). Optional per item — content
 *  sizing is the default — and always subordinate to the containment floor:
 *  the panel clamps still win, so a generous preference degrades to scroll,
 *  never to painting outside the scope. A BANK shelf (ChromeShelf) applies it
 *  to the panel directly; a STRIP shelf (ChromeStripRail) maps its depth-axis
 *  dimension (width on side rails, height on top/bottom) onto the drawer depth
 *  and floors the along-axis, so the same tab reads well in either home. */
export type ChromePanelSize = { width?: string; height?: string };

/** One item in a strip: a shelf (opens a drawer) or a control tab (static). */
export type ChromeStripItem =
  | {
      id: string;
      kind: "shelf";
      label: string;
      icon?: ReactNode;
      iconScale?: number;
      mnemonicIndex?: number;
      /** A hotkey that toggles this shelf (bound through the enclosing scope);
       *  also lights the mnemonic when the label contains its letter. */
      hotkey?: string;
      panelLabel: string;
      /** Preferred panel size; the depth-axis dimension re-drives the strip's
       *  drawer depth while this shelf is open (see ChromePanelSize). */
      panelSize?: ChromePanelSize;
      panel: ReactNode;
    }
  | {
      id: string;
      kind: "control";
      label: string;
      /** Optional content-layout class the control tab wears (e.g. the cluster),
       *  so a control carried into a strip keeps the skin the bank path gave it. */
      className?: string;
      content: ReactNode;
    }
  | {
      /** An inert placeholder the consumer splices in to preview a drop's landing
       *  slot — reserves a dragged tab's gap in the run without a control of its
       *  own. Never draggable, never measured. */
      id: string;
      kind: "spacer";
      label: string;
      icon?: ReactNode;
      iconScale?: number;
    };
