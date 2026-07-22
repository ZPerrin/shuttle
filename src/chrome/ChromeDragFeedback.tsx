import type { CSSProperties, ReactNode } from "react";
import type { ChromeDragState } from "./useChromeDrag";

/* ── Drag feedback: ghost + drop hints (drawn from the controller's state).
      System-owned so every consumer (the app's chrome, the bench) draws the
      same gesture language; the hint boxes wear `.chr-drop-hint`
      (ChromeSystem.css). ─────────────────────────────────────────────────── */

/** What the ghost needs to know about the dragged item — a deliberate sliver of
 *  the consumer's registry entry, so registries stay consumer-shaped. */
export type ChromeGhostContent = {
  label: string;
  icon?: ReactNode;
  iconScale?: number;
};

/**
 * The floating ghost: a simplified stand-in wearing the `chr-tab` skin, pinned
 * in scope layout coordinates under the pointer. It reuses the tab's edge box
 * (so a side-rail ghost reads vertical, a bottom ghost horizontal) and shows the
 * item's icon or label. Non-interactive; `left`/`top` carry a transition only
 * during the snap-back home.
 */
export function ChromeGhost({
  drag,
  content,
  snapBackMs,
}: {
  drag: ChromeDragState;
  content: ChromeGhostContent;
  snapBackMs: number;
}) {
  const { ghostRect, edge, snapping, verdict } = drag;
  const hasIcon = content.icon !== undefined;
  // Over a join, the ghost wears an accent treatment — the visual pair of the
  // join hint lighting up the target rail, so the merge reads at both ends.
  const merging = verdict.kind === "join";
  const style: CSSProperties = {
    left: `${ghostRect.x}px`,
    top: `${ghostRect.y}px`,
    width: `${ghostRect.width}px`,
    height: `${ghostRect.height}px`,
    transition: snapping ? `left ${snapBackMs}ms ease-out, top ${snapBackMs}ms ease-out` : "none",
  };
  if (hasIcon && content.iconScale && content.iconScale !== 1) {
    (style as Record<string, string>)["--chr-icon-scale"] = String(content.iconScale);
  }
  return (
    <div
      className="chr-tab"
      data-edge={edge}
      data-ghost="true"
      data-merging={merging ? "true" : undefined}
      data-icon={hasIcon ? "true" : undefined}
      style={style}
    >
      {hasIcon ? <span className="chr-tab-icon">{content.icon}</span> : content.label}
    </div>
  );
}

/** Place a dock drop-hint outline at the prospective detached rail: sized to the
 *  dragged tab (its origin rect), positioned by edge + along-edge fraction. */
export function dockHintStyle(drag: ChromeDragState): CSSProperties | null {
  if (drag.verdict.kind !== "dock") {
    return null;
  }
  const { edge, offset } = drag.verdict;
  const { paneSize, originRect } = drag;
  // A tab is thin on one axis (its depth) and long on the other (its content).
  // Derive both from the origin's short/long side so the hint reads correctly
  // even for a cross-axis dock (a horizontal tab landing on a vertical edge).
  const thick = Math.min(originRect.width, originRect.height);
  const along = Math.max(originRect.width, originRect.height);
  switch (edge) {
    case "bottom":
      return { left: `${offset * paneSize.width}px`, bottom: 0, width: `${along}px`, height: `${thick}px` };
    case "top":
      return { left: `${offset * paneSize.width}px`, top: 0, width: `${along}px`, height: `${thick}px` };
    case "left":
      return { top: `${offset * paneSize.height}px`, left: 0, width: `${thick}px`, height: `${along}px` };
    case "right":
      return { top: `${offset * paneSize.height}px`, right: 0, width: `${thick}px`, height: `${along}px` };
  }
}

/** Place a join drop-hint around the TARGET rail's tab-run box, read from the
 *  drag's railId→rect lookup (measured once at grip-down — no re-measure). The
 *  rail you'd merge into lights up, distinct from the dock outline. */
export function joinHintStyle(drag: ChromeDragState): CSSProperties | null {
  if (drag.verdict.kind !== "join") {
    return null;
  }
  const rect = drag.railRects[drag.verdict.railId];
  if (!rect) {
    return null;
  }
  return { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px` };
}
