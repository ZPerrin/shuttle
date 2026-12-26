import { useCallback, useEffect, useRef, useState } from "react";
import type { Dispatch, PointerEvent as ReactPointerEvent, RefObject, SetStateAction } from "react";
import { clientPointInLayout, descendantRectInLayout, type LayoutRect } from "./interaction";
import { prefersReducedMotion } from "../lib/dom";
import {
  resolveDrop,
  type DragThresholds,
  type DropVerdict,
  type RailGeometry,
} from "./chromeDrag";
import { moveItem, type ChromeLayoutState, type MoveTarget } from "./chromeLayout";
import type { ChromeEdge } from "./chromeTypes";
import { useSlideLifecycle } from "../slides/slideLifecycle";

/**
 * useChromeDrag — the gesture controller that turns a grip press into a chrome
 * move. It wires the earlier units together: it MEASURES the pane and every
 * rail/item into `RailGeometry[]` (Unit 2's input) once at grip-down, PROJECTS
 * the moving pointer through the canvas zoom with `clientPointInLayout` and runs
 * `resolveDrop` (Unit 2), and APPLIES the verdict through `moveItem` (Unit 1).
 * All of it runs in the pane's unscaled layout coordinates, because the test
 * bench sits on a zoomed canvas — the same projection the seam drag uses.
 *
 * The gesture template mirrors TestBench.tsx's seam drag: fence the canvas, take the
 * pointer with `setPointerCapture`, track on window listeners, release on up.
 * The controller stays content-agnostic — it reports the live drag state and the
 * consumer draws the ghost, the source dim, and the drop previews from it.
 */

/** The live drag, as the consumer needs it to draw ghost + previews. Null when
 *  no drag is in flight. */
export type ChromeDragState = {
  /** The item id being dragged. */
  itemId: string;
  /** The source rail's edge — the ghost wears the tab skin for this edge. */
  edge: ChromeEdge;
  /** The dragged lip's resting rect, in pane layout coords (snap-back home). */
  originRect: LayoutRect;
  /** The ghost box: origin size, x/y tracking the pointer. */
  ghostRect: LayoutRect;
  /** The pane's layout size, for positioning a dock hint. */
  paneSize: { width: number; height: number };
  /** Each rail's tab-run box (union of its item lips), keyed by rail id — measured
   *  once at grip-down. The merge treatment reads the target rail's run rect from
   *  here to light it up, rather than re-measuring mid-drag. */
  railRects: Record<string, LayoutRect>;
  /** The live drop resolution, driving the preview (join spacer / dock hint). */
  verdict: DropVerdict;
  /** True through the snap-back animation home (a `none` drop or same-slot). */
  snapping: boolean;
};

/** The immutable geometry captured at grip-down; the moving parts live in state. */
type DragSession = {
  itemId: string;
  pointerId: number;
  gripEl: Element;
  paneSize: { width: number; height: number };
  rails: RailGeometry[];
  /** The dragged lip's RESTING rect (open-strip displacement compensated) — the
   *  snap-back home target and the ghost's size. */
  originRect: LayoutRect;
  /** The dragged lip's rect AS GRABBED (raw DOM, still displaced if its strip was
   *  open) — the grab anchor, so the ghost sits under the cursor from frame one. */
  originRectRaw: LayoutRect;
  edge: ChromeEdge;
  /** The item's source rail + index, for the same-slot no-op guard. */
  srcRailId: string;
  srcIndex: number;
  /** The item's edge constraint, captured at grip-down (undefined = all). */
  allowedEdges: ChromeEdge[] | undefined;
  /** Pointer-to-origin offset (from the as-grabbed rect), so the ghost stays
   *  pinned under the grab point. */
  grab: { x: number; y: number };
  /** The latest verdict, read at pointer-up without a state round-trip. */
  verdict: DropVerdict;
};

type UseChromeDragArgs = {
  /** The pane element — the layout-coordinate root for all projection. */
  paneRef: RefObject<HTMLElement | null>;
  /** setLayout for the pane's own ChromeLayoutState (a verdict lands here). */
  setLayout: Dispatch<SetStateAction<ChromeLayoutState>>;
  /** Live snap thresholds (from the Drag & snap tuning group). */
  thresholds: DragThresholds;
  /** Snap-back duration in ms (0 = instant). */
  snapBackMs: number;
  /** Drop any open surface at grip-down, so a drawer doesn't hang open. */
  closeSurface: () => void;
  /** Per-item edge constraint (the layer-3 escape hatch): the edges this item
   *  may live on, undefined meaning all. Read once at grip-down. */
  allowedEdgesFor?: (itemId: string) => ChromeEdge[] | undefined;
};

/** The union bounding box of a set of rects — a rail's tab-run box. */
function unionRects(rects: LayoutRect[]): LayoutRect {
  const minX = Math.min(...rects.map((r) => r.x));
  const minY = Math.min(...rects.map((r) => r.y));
  const maxX = Math.max(...rects.map((r) => r.x + r.width));
  const maxY = Math.max(...rects.map((r) => r.y + r.height));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/**
 * Undo an OPEN strip's inward drawer slide on a measured rect, recovering the
 * tab's RESTING position. When a strip is open its `.chr-strip` is translated by
 * `--chr-drawer` on the perpendicular (inward) axis (ChromeSystem.css, the
 * `data-open` strip transforms), so any rail measured while open reads shifted by
 * that vector. We measure first (settled geometry — the close transition would
 * leave the DOM mid-motion for frames) and compensate here: subtract the inward
 * slide per edge. Pure and exported so the compensation is unit-testable without
 * a DOM measurement harness.
 */
export function compensateOpenStrip(rect: LayoutRect, edge: ChromeEdge, drawerPx: number): LayoutRect {
  switch (edge) {
    case "left":
      return { ...rect, x: rect.x - drawerPx };
    case "right":
      return { ...rect, x: rect.x + drawerPx };
    case "top":
      return { ...rect, y: rect.y - drawerPx };
    case "bottom":
      return { ...rect, y: rect.y + drawerPx };
  }
}

/** The resolved `--chr-drawer` translate, in layout px. The token is written by
 *  the slide in layout px on the pane scope (tokenStyle), and the rail sits
 *  inside that scope, so the computed value needs no client-px conversion. */
function readDrawerPx(railEl: Element): number {
  const raw = getComputedStyle(railEl).getPropertyValue("--chr-drawer").trim();
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : 240;
}

/**
 * Measure the pane's resting chrome into RailGeometry[], plus the dragged item's
 * origin and source slot. Reads the DOM stamps Unit 3 lays down: `data-rail-id`
 * on each rail, `data-chrome-item` on each lip. A rail's tab-run box is the
 * union of its item rects (the rail element itself spans the whole edge, so its
 * own box is not the run). An OPEN strip is measured mid-slide (its tabs ride
 * inward by `--chr-drawer`), so its rects are compensated back to rest here.
 * Returns null if the dragged item isn't found.
 */
function measurePane(
  paneEl: HTMLElement,
  draggedId: string,
): Omit<DragSession, "itemId" | "pointerId" | "gripEl" | "grab" | "verdict" | "allowedEdges"> | null {
  const railEls = Array.from(paneEl.querySelectorAll<HTMLElement>("[data-rail-id]"));
  const rails: RailGeometry[] = [];
  let originRect: LayoutRect | null = null;
  let originRectRaw: LayoutRect | null = null;
  let edge: ChromeEdge = "bottom";
  let srcRailId = "";
  let srcIndex = -1;

  for (const railEl of railEls) {
    const railId = railEl.dataset.railId ?? "";
    const railEdge = (railEl.dataset.edge as ChromeEdge | undefined) ?? "bottom";
    const itemEls = Array.from(railEl.querySelectorAll<HTMLElement>("[data-chrome-item]"));
    if (itemEls.length === 0) {
      continue;
    }
    // An open strip's tabs are translated inward by --chr-drawer. Measure the raw
    // (possibly displaced) rects, then undo the slide so the drop resolves against
    // the resting positions the rail returns to once the surface closes.
    const openStrip = railEl.dataset.mode === "strip" && railEl.dataset.open === "true";
    const drawerPx = openStrip ? readDrawerPx(railEl) : 0;
    const rawRects = itemEls.map((el) => descendantRectInLayout(paneEl, el));
    const itemRects = openStrip
      ? rawRects.map((rect) => compensateOpenStrip(rect, railEdge, drawerPx))
      : rawRects;
    rails.push({ id: railId, edge: railEdge, rect: unionRects(itemRects), itemRects });
    itemEls.forEach((el, index) => {
      if (el.dataset.chromeItem === draggedId) {
        originRect = itemRects[index]; // resting — snap-back home + ghost size
        originRectRaw = rawRects[index]; // as-grabbed — grab anchor
        edge = railEdge;
        srcRailId = railId;
        srcIndex = index;
      }
    });
  }

  if (!originRect || !originRectRaw) {
    return null;
  }
  return {
    paneSize: { width: paneEl.clientWidth, height: paneEl.clientHeight },
    rails,
    originRect,
    originRectRaw,
    edge,
    srcRailId,
    srcIndex,
  };
}

/**
 * Turn a live verdict into a `moveItem` target, or flag the drag as a no-op that
 * belongs at home. `"same-slot"` mirrors moveItem's own index adjustment (a
 * re-join past the vacated slot steps back one) to detect a drop that changes
 * nothing; `none` returns null so the caller snaps back.
 */
function verdictToTarget(
  verdict: DropVerdict,
  session: DragSession,
): MoveTarget | "same-slot" | null {
  if (verdict.kind === "join") {
    if (verdict.railId === session.srcRailId) {
      let index = verdict.index;
      if (session.srcIndex < verdict.index) {
        index -= 1;
      }
      if (index === session.srcIndex) {
        return "same-slot";
      }
    }
    return { kind: "join", railId: verdict.railId, index: verdict.index };
  }
  if (verdict.kind === "dock") {
    return { kind: "dock", edge: verdict.edge, offset: verdict.offset };
  }
  return null;
}

export function useChromeDrag({
  paneRef,
  setLayout,
  thresholds,
  snapBackMs,
  closeSurface,
  allowedEdgesFor,
}: UseChromeDragArgs): {
  drag: ChromeDragState | null;
  startDrag: (itemId: string, event: ReactPointerEvent) => void;
} {
  const { isActive } = useSlideLifecycle();
  const [drag, setDrag] = useState<ChromeDragState | null>(null);

  // The captured geometry, and live tuning read by the listeners without ever
  // re-subscribing them.
  const sessionRef = useRef<DragSession | null>(null);
  const thresholdsRef = useRef(thresholds);
  thresholdsRef.current = thresholds;
  const snapBackMsRef = useRef(snapBackMs);
  snapBackMsRef.current = snapBackMs;
  const closeSurfaceRef = useRef(closeSurface);
  closeSurfaceRef.current = closeSurface;
  const allowedEdgesForRef = useRef(allowedEdgesFor);
  allowedEdgesForRef.current = allowedEdgesFor;
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const snapTimerRef = useRef<number | null>(null);

  // The window handlers, held in refs so the registered wrappers keep one stable
  // identity for the whole hook life (add/remove always match).
  const onMoveRef = useRef<(event: PointerEvent) => void>(() => {});
  const onUpRef = useRef<() => void>(() => {});
  const onKeyRef = useRef<(event: KeyboardEvent) => void>(() => {});
  const moveListener = useCallback((event: PointerEvent) => onMoveRef.current(event), []);
  const upListener = useCallback(() => onUpRef.current(), []);
  const keyListener = useCallback((event: KeyboardEvent) => onKeyRef.current(event), []);

  // Detach the listeners and release the pointer capture — the single teardown
  // both a drop and an Escape run.
  const teardown = useCallback(() => {
    window.removeEventListener("pointermove", moveListener);
    window.removeEventListener("pointerup", upListener);
    window.removeEventListener("pointercancel", upListener);
    window.removeEventListener("keydown", keyListener, true);
    const session = sessionRef.current;
    if (session) {
      const el = session.gripEl as Element & {
        hasPointerCapture?: (id: number) => boolean;
        releasePointerCapture?: (id: number) => void;
      };
      try {
        if (el.hasPointerCapture?.(session.pointerId)) {
          el.releasePointerCapture?.(session.pointerId);
        }
      } catch {
        // ignore — capture may already be gone.
      }
    }
  }, [moveListener, upListener, keyListener]);

  // Drop the session, clear any snap timer, blank the state.
  const clearDrag = useCallback(() => {
    sessionRef.current = null;
    if (snapTimerRef.current !== null) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
    setDrag(null);
  }, []);

  // Ride the ghost home over the tuned duration, then clear. Reduced motion (or a
  // 0 duration) skips to the clear. Turn the transition on first, set the target
  // next frame, so `left`/`top` actually animate rather than jump.
  const snapBackHome = useCallback(() => {
    const session = sessionRef.current;
    if (!session) {
      return;
    }
    const ms = snapBackMsRef.current;
    if (ms <= 0 || prefersReducedMotion()) {
      clearDrag();
      return;
    }
    const home = session.originRect;
    setDrag((prev) => (prev ? { ...prev, snapping: true } : prev));
    window.requestAnimationFrame(() => {
      setDrag((prev) => (prev ? { ...prev, ghostRect: home } : prev));
    });
    snapTimerRef.current = window.setTimeout(() => clearDrag(), ms);
  }, [clearDrag]);

  // (Re)point the handler refs each render so they read current closures.
  onMoveRef.current = (event: PointerEvent) => {
    const session = sessionRef.current;
    const paneEl = paneRef.current;
    if (!session || !paneEl) {
      return;
    }
    const point = clientPointInLayout(paneEl, { x: event.clientX, y: event.clientY });
    const verdict = resolveDrop(
      point,
      session.paneSize,
      session.rails,
      thresholdsRef.current,
      session.allowedEdges,
    );
    session.verdict = verdict;
    const ghostRect: LayoutRect = {
      x: point.x - session.grab.x,
      y: point.y - session.grab.y,
      width: session.originRect.width,
      height: session.originRect.height,
    };
    setDrag((prev) => (prev ? { ...prev, ghostRect, verdict } : prev));
  };

  onUpRef.current = () => {
    const session = sessionRef.current;
    teardown();
    if (!session) {
      return;
    }
    const target = verdictToTarget(session.verdict, session);
    if (target && target !== "same-slot") {
      // A real move: rewrite the layout; the item re-renders in its new home, so
      // the ghost simply clears (no snap).
      setLayout((current) => moveItem(current, session.itemId, target));
      clearDrag();
    } else {
      // `none` or same-slot: nothing changes, ride the ghost back home.
      snapBackHome();
    }
  };

  onKeyRef.current = (event: KeyboardEvent) => {
    if (event.key !== "Escape") {
      return;
    }
    // Cancel: restore the source, apply no move, skip the snap animation.
    event.preventDefault();
    event.stopPropagation();
    teardown();
    clearDrag();
  };

  const startDrag = useCallback(
    (itemId: string, event: ReactPointerEvent) => {
      if (!isActiveRef.current) {
        return;
      }
      const paneEl = paneRef.current;
      if (!paneEl) {
        return;
      }
      // Own the gesture: fence the canvas pan/zoom, block text selection, take
      // the pointer so the drag tracks anywhere.
      event.preventDefault();
      event.stopPropagation();

      // A grip-down mid-snap-back: abandon the previous ghost cleanly first.
      if (sessionRef.current || snapTimerRef.current !== null) {
        teardown();
        clearDrag();
      }

      // Measure the resting geometry, THEN dismiss any open surface. Measure-first
      // for settled geometry: closing first would leave the DOM mid-transition for
      // frames. The one thing measure-first sees displaced — an open strip's tabs,
      // slid inward by --chr-drawer — is compensated in measurePane; the close is
      // only so a drawer doesn't hang open through the drag.
      const measured = measurePane(paneEl, itemId);
      if (!measured) {
        return;
      }
      // Grabbing an open BANK shelf's own grip captures the pointer on the slab
      // lip, which closeSurface then unmounts — the capture silently drops, but the
      // window listeners keep tracking the drag, so teardown's hasPointerCapture
      // guard is enough (it simply finds no capture to release).
      closeSurfaceRef.current();

      const startPoint = clientPointInLayout(paneEl, { x: event.clientX, y: event.clientY });
      const grip = event.currentTarget as Element & { setPointerCapture?: (id: number) => void };
      // Capture keeps the pointer on the grip even past the pane; a failure (no
      // active pointer) must never abort the drag — the window listeners track it.
      try {
        grip.setPointerCapture?.(event.pointerId);
      } catch {
        // ignore — proceed on the window listeners alone.
      }

      sessionRef.current = {
        itemId,
        pointerId: event.pointerId,
        gripEl: grip,
        paneSize: measured.paneSize,
        rails: measured.rails,
        originRect: measured.originRect,
        originRectRaw: measured.originRectRaw,
        edge: measured.edge,
        srcRailId: measured.srcRailId,
        srcIndex: measured.srcIndex,
        allowedEdges: allowedEdgesForRef.current?.(itemId),
        // Anchor to the AS-GRABBED rect so the ghost sits under the cursor even
        // when the source strip was open (displaced); snap-back still targets the
        // resting originRect.
        grab: { x: startPoint.x - measured.originRectRaw.x, y: startPoint.y - measured.originRectRaw.y },
        verdict: { kind: "none" },
      };

      window.addEventListener("pointermove", moveListener);
      window.addEventListener("pointerup", upListener);
      window.addEventListener("pointercancel", upListener);
      window.addEventListener("keydown", keyListener, true);

      // The rail run rects, keyed by id — a stable lookup for the whole drag (rail
      // geometry is captured at grip-down), so the merge treatment can outline the
      // target rail's run without re-measuring.
      const railRects: Record<string, LayoutRect> = {};
      for (const rail of measured.rails) {
        railRects[rail.id] = rail.rect;
      }

      setDrag({
        itemId,
        edge: measured.edge,
        originRect: measured.originRect,
        // Start the ghost over the grabbed tab (raw), not its resting slot.
        ghostRect: measured.originRectRaw,
        paneSize: measured.paneSize,
        railRects,
        verdict: { kind: "none" },
        snapping: false,
      });
    },
    [paneRef, teardown, clearDrag, moveListener, upListener, keyListener],
  );

  // Unmounting mid-drag (slide remount) must not leak listeners or timers.
  useEffect(() => {
    if (isActive) {
      return;
    }
    teardown();
    clearDrag();
  }, [isActive, teardown, clearDrag]);

  useEffect(() => {
    return () => {
      teardown();
      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
      }
    };
  }, [teardown]);

  return { drag, startDrag };
}
