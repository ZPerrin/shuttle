// src/drawing/bindingsOps.ts
//
// Pure, order-sensitive edits over a deck's DrawingBindings map. Extracted
// from DrawingSurface so the ordering semantics (append-at-end on add,
// adjacent-swap on reorder, prune-to-empty on remove) are pinned by direct
// unit tests instead of living only inside component closures.
import type { DrawingBindings } from "./drawingSidecar";

/**
 * Multi-selection quick-toggle: each of `selectedIds` gets `slideId` appended
 * to its run if absent, or removed if present. An element whose run empties
 * out is dropped from the map entirely (no `{ slideIds: [] }` entries linger).
 * This is quick-toggle only — it doesn't preserve or expose per-element
 * order, unlike moveBinding/removeBinding/addBinding below.
 */
export function toggleBinding(
  bindings: DrawingBindings,
  selectedIds: readonly string[],
  slideId: string,
): DrawingBindings {
  const next = { ...bindings };
  for (const elementId of selectedIds) {
    const slideIds = next[elementId]?.slideIds ?? [];
    const updated = slideIds.includes(slideId)
      ? slideIds.filter((id) => id !== slideId)
      : [...slideIds, slideId];
    if (updated.length === 0) {
      delete next[elementId];
    } else {
      next[elementId] = { slideIds: updated };
    }
  }
  return next;
}

/**
 * Single-selection reorder: swap `slideId` with its adjacent neighbor
 * `delta` positions away (typically -1 or 1). A no-op (returns `bindings`
 * unchanged, same reference) if the element has no run, the slide isn't in
 * it, or the swap target would fall outside the run's bounds.
 */
export function moveBinding(
  bindings: DrawingBindings,
  elementId: string,
  slideId: string,
  delta: number,
): DrawingBindings {
  const run = bindings[elementId]?.slideIds;
  if (!run) return bindings;
  const index = run.indexOf(slideId);
  const swapWith = index + delta;
  if (index === -1 || swapWith < 0 || swapWith >= run.length) return bindings;
  const next = [...run];
  [next[index], next[swapWith]] = [next[swapWith], next[index]];
  return { ...bindings, [elementId]: { slideIds: next } };
}

/**
 * Single-selection removal: drops `slideId` from `elementId`'s run. If the
 * run empties out, the element is dropped from the map entirely. A no-op
 * (same reference back) if the element has no run at all.
 */
export function removeBinding(
  bindings: DrawingBindings,
  elementId: string,
  slideId: string,
): DrawingBindings {
  const run = bindings[elementId]?.slideIds;
  if (!run) return bindings;
  const updated = run.filter((id) => id !== slideId);
  const next = { ...bindings };
  if (updated.length === 0) {
    delete next[elementId];
  } else {
    next[elementId] = { slideIds: updated };
  }
  return next;
}

/**
 * Single-selection add: appends `slideId` to the end of `elementId`'s run.
 * A no-op (same reference back) if the slide is already bound.
 */
export function addBinding(
  bindings: DrawingBindings,
  elementId: string,
  slideId: string,
): DrawingBindings {
  const run = bindings[elementId]?.slideIds ?? [];
  if (run.includes(slideId)) return bindings;
  return { ...bindings, [elementId]: { slideIds: [...run, slideId] } };
}
