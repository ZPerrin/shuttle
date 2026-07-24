/**
 * dom.ts — small, dependency-free DOM/event/geometry micro-helpers shared
 * across app/chrome/canvas/slide modules. This file must import nothing (no
 * React, no sibling modules) so any leaf consumer can pull it in without
 * pulling in a layer it doesn't otherwise depend on.
 */

/** True when `target` is the kind of element that owns its own key/text
 *  input (a focused field, contenteditable region, or a native select) — the
 *  case every plain-key hotkey handler must yield to instead of firing. */
export function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

/** The user's OS/browser-level reduced-motion preference. Callers use this to
 *  skip straight to an animation's end state rather than run the transition. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Stop an event from bubbling to an ancestor gesture/keymap listener (e.g. a
 *  canvas pan/zoom fence, or a presentation keymap underneath a modal).
 *  Structurally typed so it drops into any React pointer/mouse/keyboard
 *  handler slot without importing React's event types here. */
export function stopPropagation(event: { stopPropagation(): void }): void {
  event.stopPropagation();
}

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

/** A rect-shaped value in whatever coordinate space the caller means. */
export type RectLike = { x: number; y: number; width: number; height: number };

/** The center point of an {x, y, width, height} rect. */
export function centerOfRect(rect: RectLike): { x: number; y: number } {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

/** Below this pointer-travel distance (px) a press is a click, not a drag —
 *  the canvas pan gesture and the slide-card drag gesture both debounce on
 *  this exact threshold. */
export const DRAG_START_THRESHOLD = 4;
