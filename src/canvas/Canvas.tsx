import { useEffect, useMemo, useRef, useState } from "react";
import type {
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import type { Point, ViewportState } from "./viewport";
import type { SlideDefinition } from "../slides/types";
import { type ViewportActions } from "./useViewportController";
import { tokens } from "../styles/tokens";
import { reducedMotionActive } from "./motion";
import type { DeckLayoutMode } from "./deckLayout";
import type { AttentionSnapshot } from "./attentionField";
import type { ViewportFrame } from "./frames";
import {
  previewDeckOrder,
  reseatSlidesForOrder,
  routeSlotsForSlides,
  type RouteSlot,
} from "./slideRoute";
import {
  CHAIN_TETHER_RADIUS,
  chainInsertionIndex,
  distanceToNearestCenter,
  type ChainNode,
} from "./chainGeometry";
import { useCanvasGestures } from "./useCanvasGestures";
import { useSlideDrag } from "./useSlideDrag";
import { RouteGraph } from "./RouteGraph";
import { AttentionLayer, type AttentionWell } from "./AttentionLayer";
import { SlideRenderer } from "../renderers/SlideRenderer";

type CanvasProps = {
  slides: SlideDefinition[];
  viewport: ViewportState;
  gestureActions: Pick<ViewportActions, "pan" | "zoom">;
  activeSlideId?: string;
  activeDeckId?: string;
  framedSlideIds?: string[];
  deckLayoutMode?: DeckLayoutMode;
  expandedDeckId?: string | null;
  focusedDeckId?: string | null;
  /** The deck the gaze blob should aim at, overriding the focused/expanded
   * derivation below. Undefined falls back to that derivation unchanged. */
  gazeDeckId?: string | null;
  /** Per-deck attention (0..1) driving the heatmap glow. Undefined ⇒ no glow. */
  attention?: AttentionSnapshot;
  /** Live screen-space wells for the WebGL metaball layer; called once per frame. */
  sampleWells?: (now: number) => AttentionWell[];
  /** When true, the GL metaball layer replaces the DOM gaze blob + per-node glow. */
  glAttention?: boolean;
  /** Theme id, so the GL layer re-reads the accent color on a flip. */
  theme?: string;
  /** GL unavailable — CanvasScene routes back to the DOM blob path. */
  onAttentionUnavailable?: () => void;
  settlingDeckId?: string | null;
  onDeckSettleEnd?: (deckId: string) => void;
  onSlideClick?: (slideId: string) => void;
  onDeckHover?: (deckId: string | null) => void;
  onDeckActivate?: (deckId: string) => void;
  onAttentionPointChange?: (point: { x: number; y: number }) => void;
  attentionEnabled?: boolean;
  frames?: ViewportFrame[];
  routeFrameIds?: string[];
  onDeckReorder?: (orderedSlideIds: string[]) => void;
  onOrphanSlide?: (slideId: string, position: Point) => void;
  onInsertSlide?: (slideId: string, index: number, position: Point) => void;
  onSlideReposition?: (slideId: string, position: Point) => void;
};

type DragClassification =
  | { mode: "reorder"; order: string[]; slots: RouteSlot[]; tension: number }
  | { mode: "orphaning"; tension: number }
  | { mode: "inserting"; index: number }
  | { mode: "free" };

const INTERACTIVE_SLIDE_TARGET =
  'a, button, input, select, textarea, label, [contenteditable="true"], [role="button"], [role="link"], [role="slider"]';

/** The blob's glide duration, off the same motion token its CSS transition uses. */
const GAZE_DURATION_MS = parseFloat(tokens.motion.gazeDuration);

/** Peak elongation of the goopy stretch, as a fraction of the blob's axis. */
const GAZE_STRETCH_CAP = 0.22;
/** World-space center travel below which the stretch does not fire (noise). */
const GAZE_STRETCH_THRESHOLD = 6;
/**
 * The blob's fixed intrinsic box. Its world footprint comes entirely from a
 * center-based `scale` on the transform (target size / this), so the element
 * never relayouts — position, size, and goop all ride one compositor transform.
 */
const GAZE_BLOB_SIZE = 100;

export function Canvas({
  slides,
  viewport,
  gestureActions,
  activeSlideId,
  activeDeckId,
  framedSlideIds,
  deckLayoutMode = "free",
  expandedDeckId,
  focusedDeckId,
  gazeDeckId,
  attention,
  sampleWells,
  glAttention = false,
  theme = "light",
  onAttentionUnavailable,
  settlingDeckId,
  onDeckSettleEnd,
  onSlideClick,
  onDeckHover,
  onDeckActivate,
  onAttentionPointChange,
  attentionEnabled = true,
  frames = [],
  routeFrameIds = [],
  onDeckReorder,
  onOrphanSlide,
  onInsertSlide,
  onSlideReposition,
}: CanvasProps) {
  const gestureHandlers = useCanvasGestures(gestureActions);
  const hasComposedDecks = slides.some((slide) => slide.deckId);
  const routedSlideIds = useMemo(() => {
    const framesById = new Map(frames.map((frame) => [frame.id, frame]));
    const slidesById = new Map(slides.map((slide) => [slide.id, slide]));
    const allRoutedSlideIds = routeFrameIds.flatMap(
      (frameId) => framesById.get(frameId)?.slideId ?? [],
    );

    if (!hasComposedDecks) {
      return allRoutedSlideIds;
    }

    if (!expandedDeckId) {
      return [];
    }

    return allRoutedSlideIds.filter(
      (slideId) => slidesById.get(slideId)?.deckId === expandedDeckId,
    );
  }, [expandedDeckId, frames, hasComposedDecks, routeFrameIds, slides]);
  const framedSlideIdSet = useMemo(() => {
    return new Set(frames.map((frame) => frame.slideId));
  }, [frames]);

  function layoutModeForSlide(slideId: string): DeckLayoutMode {
    const slide = slides.find((candidate) => candidate.id === slideId);

    if (!slide?.deckId) {
      return deckLayoutMode;
    }

    return expandedDeckId === slide.deckId ? "unstacked" : "stack";
  }

  /**
   * Where a drag would land, from geometry alone: within the tether a routed
   * card reorders and a framed orphan splices in; beyond it a routed card
   * breaks loose and anything else is a plain reposition.
   */
  function classifyDrag(drag: { slideId: string; position: Point }): DragClassification {
    const dragged = slides.find((slide) => slide.id === drag.slideId);

    if (!dragged) {
      return { mode: "free" };
    }

    const draggedCenter = {
      x: drag.position.x + dragged.width / 2,
      y: drag.position.y + dragged.height / 2,
    };
    const isRouted = routedSlideIds.includes(drag.slideId);
    const slidesById = new Map(slides.map((slide) => [slide.id, slide]));
    const otherCenters = routedSlideIds
      .filter((slideId) => slideId !== drag.slideId)
      .flatMap((slideId) => {
        const slide = slidesById.get(slideId);

        return slide ? [{ x: slide.x + slide.width / 2, y: slide.y + slide.height / 2 }] : [];
      });
    const distance = distanceToNearestCenter({ centers: otherCenters, position: draggedCenter });
    const withinTether = distance <= CHAIN_TETHER_RADIUS;

    if (isRouted && withinTether) {
      const slots = routeSlotsForSlides({ slides, routeSlideIds: routedSlideIds });

      return {
        mode: "reorder",
        order: previewDeckOrder({ slots, draggedSlideId: drag.slideId, dragPosition: drag.position }),
        slots,
        tension: Math.max(0, Math.min(1, distance / CHAIN_TETHER_RADIUS)),
      };
    }

    if (isRouted) {
      return { mode: "orphaning", tension: 1 };
    }

    if (framedSlideIdSet.has(drag.slideId) && withinTether) {
      return {
        mode: "inserting",
        index: chainInsertionIndex({ centers: otherCenters, position: draggedCenter }),
      };
    }

    return { mode: "free" };
  }

  const slideDrag = useSlideDrag({
    slides,
    viewport,
    isEnabled: true,
    onDrop: (slideId, position) => {
      if (layoutModeForSlide(slideId) === "stack") {
        onSlideReposition?.(slideId, position);
        return;
      }

      const outcome = classifyDrag({ slideId, position });

      if (outcome.mode === "reorder") {
        onDeckReorder?.(outcome.order);
        return;
      }

      if (outcome.mode === "orphaning") {
        onOrphanSlide?.(slideId, position);
        return;
      }

      if (outcome.mode === "inserting") {
        onInsertSlide?.(slideId, outcome.index, position);
        return;
      }

      onSlideReposition?.(slideId, position);
    },
  });

  // Transient drag preview: the dragged card tracks the pointer while the
  // chain previews the drop outcome — siblings re-seat for a reorder, the
  // chain seals when a card is pulled past the tether, forming edges preview
  // a splice. Committed state is untouched until the drop.
  const preview = useMemo(() => {
    const drag = slideDrag.drag;

    if (!drag) {
      return {
        slides,
        chainSlideIds: routedSlideIds,
        tension: 0,
        ghostSlot: null as { x: number; y: number; width: number; height: number } | null,
        formingSlideId: undefined as string | undefined,
      };
    }

    const withDragOverride = (list: SlideDefinition[]) =>
      list.map((slide) =>
        slide.id === drag.slideId ? { ...slide, x: drag.position.x, y: drag.position.y } : slide,
      );

    if (layoutModeForSlide(drag.slideId) === "stack") {
      const draggedSlide = slides.find((slide) => slide.id === drag.slideId);
      const delta = draggedSlide
        ? {
            x: drag.position.x - draggedSlide.x,
            y: drag.position.y - draggedSlide.y,
          }
        : { x: 0, y: 0 };

      return {
        // A collapsed deck is one draggable object. Preserve every card's
        // relative stack offset during the transient preview so coordinate-
        // based lead selection cannot promote a buried card mid-drag.
        slides: slides.map((slide) =>
          slide.deckId === draggedSlide?.deckId
            ? { ...slide, x: slide.x + delta.x, y: slide.y + delta.y }
            : slide,
        ),
        chainSlideIds: routedSlideIds,
        tension: 0,
        ghostSlot: null,
        formingSlideId: undefined,
      };
    }

    const outcome = classifyDrag(drag);

    if (outcome.mode === "reorder") {
      const seated = reseatSlidesForOrder({
        slides,
        slots: outcome.slots,
        orderedSlideIds: outcome.order,
      });
      const dragged = slides.find((slide) => slide.id === drag.slideId);
      const ghost = outcome.slots[outcome.order.indexOf(drag.slideId)];

      return {
        slides: withDragOverride(seated),
        chainSlideIds: outcome.order,
        tension: outcome.tension,
        ghostSlot:
          ghost && dragged
            ? { x: ghost.x, y: ghost.y, width: dragged.width, height: dragged.height }
            : null,
        formingSlideId: undefined,
      };
    }

    if (outcome.mode === "orphaning") {
      const remaining = routedSlideIds.filter((slideId) => slideId !== drag.slideId);
      const slots = routeSlotsForSlides({ slides, routeSlideIds: routedSlideIds });
      const seated = reseatSlidesForOrder({ slides, slots, orderedSlideIds: remaining });

      return {
        slides: withDragOverride(seated),
        chainSlideIds: remaining,
        tension: outcome.tension,
        ghostSlot: null,
        formingSlideId: undefined,
      };
    }

    if (outcome.mode === "inserting") {
      const chain = [...routedSlideIds];

      chain.splice(outcome.index, 0, drag.slideId);

      return {
        slides: withDragOverride(slides),
        chainSlideIds: chain,
        tension: 0,
        ghostSlot: null,
        formingSlideId: drag.slideId,
      };
    }

    return {
      slides: withDragOverride(slides),
      chainSlideIds: routedSlideIds,
      tension: 0,
      ghostSlot: null,
      formingSlideId: undefined,
    };
    // classifyDrag reads only values already listed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    deckLayoutMode,
    expandedDeckId,
    frames,
    routeFrameIds,
    routedSlideIds,
    slideDrag.drag,
    slides,
  ]);

  /**
   * The gaze blob's world-coordinate footprint — the distance-legible focus
   * cue that sits behind the cards. An expanded deck aims it at the active
   * slide; a focused (collapsed) deck aims it at that deck's bounding box.
   * Inflated 35% per axis so it overflows the cards it haloes; the CSS
   * transition glides it between decks as the arrow keys move focus.
   */
  const gazeBlob = useMemo(() => {
    const deckBoundingBox = (deckId: string) => {
      const deckSlides = slides.filter((candidate) => candidate.deckId === deckId);

      if (deckSlides.length === 0) {
        return null;
      }

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;

      for (const slide of deckSlides) {
        minX = Math.min(minX, slide.x);
        minY = Math.min(minY, slide.y);
        maxX = Math.max(maxX, slide.x + slide.width);
        maxY = Math.max(maxY, slide.y + slide.height);
      }

      return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    };

    let rect: { x: number; y: number; width: number; height: number } | null = null;
    // A leader deck other than the expanded one pulls the gaze to its box; a
    // leader that IS the expanded deck (or none) leaves the blob on the active
    // slide, preserving slide-mode behavior. Outside slide mode the target is
    // the gaze deck if set, else the focused deck (the pre-field derivation).
    const pulledAwayDeckId =
      expandedDeckId && gazeDeckId && gazeDeckId !== expandedDeckId ? gazeDeckId : null;

    if (pulledAwayDeckId) {
      rect = deckBoundingBox(pulledAwayDeckId);
    } else if (expandedDeckId) {
      const slide = slides.find((candidate) => candidate.id === activeSlideId);

      if (slide) {
        rect = { x: slide.x, y: slide.y, width: slide.width, height: slide.height };
      }
    } else {
      const targetDeckId = gazeDeckId ?? focusedDeckId;

      if (targetDeckId) {
        rect = deckBoundingBox(targetDeckId);
      }
    }

    if (!rect) {
      return null;
    }

    // Inflate per axis, then clamp to a minimum SCREEN footprint — the blob
    // lives in world coordinates, so without the clamp it shrinks into
    // invisibility at overview zoom, exactly where a distance cue matters most.
    // The center is the rect's exact center, invariant under the clamp, so only
    // a real focus change (not a zoom) ever moves it.
    let width = rect.width * 2.1;
    let height = rect.height * 2.1;
    const minWidth = 320 / viewport.scale;
    const minHeight = 210 / viewport.scale;

    if (width < minWidth) {
      width = minWidth;
    }
    if (height < minHeight) {
      height = minHeight;
    }

    return {
      cx: rect.x + rect.width / 2,
      cy: rect.y + rect.height / 2,
      width,
      height,
    };
  }, [activeSlideId, expandedDeckId, focusedDeckId, gazeDeckId, slides, viewport.scale]);

  /**
   * Goop. As focus moves the blob glides on the camera's clock; here it also
   * behaves like fluid clinging to the slides' mass — when its center jumps it
   * elongates toward the destination along the dominant axis (with a light
   * perpendicular squash), then relaxes to round at the glide's half-point.
   * The center is the rect's exact center, so zoom (which only reflows the
   * clamp) never nudges it — only a real focus change fires the stretch.
   */
  const prevGazeCenterRef = useRef<{ x: number; y: number } | null>(null);
  const relaxTimerRef = useRef<number | null>(null);
  const [gazeStretch, setGazeStretch] = useState<{ sx: number; sy: number }>({ sx: 1, sy: 1 });

  useEffect(() => {
    if (!gazeBlob) {
      prevGazeCenterRef.current = null;
      return;
    }

    const center = { x: gazeBlob.cx, y: gazeBlob.cy };
    const prev = prevGazeCenterRef.current;

    prevGazeCenterRef.current = center;

    if (!prev || reducedMotionActive()) {
      return;
    }

    const dx = center.x - prev.x;
    const dy = center.y - prev.y;
    const distance = Math.hypot(dx, dy);

    // Below threshold means no real focus change — e.g. a zoom flight only
    // reflows the clamp, leaving the center fixed. Don't touch the pending
    // relax here (that would strand a stretch mid-flight); just skip.
    if (distance < GAZE_STRETCH_THRESHOLD) {
      return;
    }

    // Normalize travel by the blob's own width so a hop of roughly one blob
    // reaches the cap; the perpendicular axis squashes at a gentler rate.
    const k = Math.min(GAZE_STRETCH_CAP, (distance / gazeBlob.width) * GAZE_STRETCH_CAP);

    setGazeStretch(
      Math.abs(dx) >= Math.abs(dy)
        ? { sx: 1 + k, sy: 1 - k * 0.5 }
        : { sx: 1 - k * 0.5, sy: 1 + k },
    );

    // Relax to round at the glide's half-point. Reschedule (not stack) so a
    // fresh hop restarts the settle; only a new stretch resets the clock.
    if (relaxTimerRef.current !== null) {
      window.clearTimeout(relaxTimerRef.current);
    }
    relaxTimerRef.current = window.setTimeout(() => {
      setGazeStretch({ sx: 1, sy: 1 });
      relaxTimerRef.current = null;
    }, GAZE_DURATION_MS / 2);
  }, [gazeBlob]);

  useEffect(
    () => () => {
      if (relaxTimerRef.current !== null) {
        window.clearTimeout(relaxTimerRef.current);
      }
    },
    [],
  );

  const chainNodes = useMemo(() => {
    const slidesById = new Map(preview.slides.map((slide) => [slide.id, slide]));

    return preview.chainSlideIds.flatMap((slideId) => {
      const slide = slidesById.get(slideId);

      return slide
        ? [{ slideId: slide.id, x: slide.x, y: slide.y, width: slide.width, height: slide.height }]
        : [];
    }) satisfies ChainNode[];
  }, [preview]);

  function noteAttentionPoint(event: ReactMouseEvent<HTMLElement> | ReactPointerEvent<HTMLElement>) {
    onAttentionPointChange?.({
      x: event.clientX,
      y: event.clientY,
    });
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLElement>) {
    noteAttentionPoint(event);

    if (event.target instanceof Element) {
      const deckId = event.target.closest<HTMLElement>("[data-deck-id]")?.dataset.deckId;

      if (deckId) {
        onDeckActivate?.(deckId);
      }
    }

    if (slideDrag.onSlidePointerDown(event)) {
      return;
    }

    gestureHandlers.onPointerDown(event);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLElement>) {
    noteAttentionPoint(event);
    const deckId = event.target instanceof Element
      ? event.target.closest<HTMLElement>("[data-deck-id]")?.dataset.deckId
      : undefined;

    onDeckHover?.(deckId ?? null);
    slideDrag.onPointerMove(event);
    // Unclaimed pointers still pan: the gesture hook only tracks pointers it
    // saw go down, so forwarding is safe either way.
    gestureHandlers.onPointerMove(event);
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLElement>) {
    slideDrag.onPointerUp(event);
    gestureHandlers.onPointerUp(event);
  }

  function handlePointerCancel(event: ReactPointerEvent<HTMLElement>) {
    slideDrag.onPointerCancel(event);
    gestureHandlers.onPointerCancel(event);
  }

  function handleClick(event: ReactMouseEvent<HTMLElement>) {
    noteAttentionPoint(event);

    if (slideDrag.consumeClickSuppression()) {
      return;
    }

    if (!(event.target instanceof Element)) {
      return;
    }

    // A non-interactive part of a card opens the presentation scene at every scale band.
    // Embedded controls keep their native behavior, while slide dragging
    // remains independently gated to the zoomed-out map above.
    if (event.target.closest(INTERACTIVE_SLIDE_TARGET)) {
      return;
    }

    const slideElement = event.target.closest<HTMLElement>("[data-slide-id]");
    const slideId = slideElement?.dataset.slideId;

    if (slideId) {
      const deckId = slideElement?.dataset.deckId;

      if (deckId) {
        onDeckActivate?.(deckId);
      }
      onSlideClick?.(slideId);
    }
  }

  return (
    <section
      className="canvas-shell"
      aria-label="Infinite canvas"
      data-attention-layer={glAttention ? "gl" : undefined}
      onWheel={gestureHandlers.onWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={() => onDeckHover?.(null)}
      onMouseMove={noteAttentionPoint}
      onClick={handleClick}
    >
      {/* Under the cards (before `.canvas-plane`): the transparent metaball field.
          Only mounted when the GL path is active; its failure calls
          onAttentionUnavailable, which routes back to the DOM gaze blob below. */}
      {glAttention && sampleWells ? (
        <AttentionLayer
          sampleWells={sampleWells}
          theme={theme}
          enabled={attentionEnabled}
          onUnavailable={onAttentionUnavailable}
        />
      ) : null}
      <div
        className="canvas-plane"
        style={{
          transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.scale})`,
        } as CSSProperties}
      >
        {/* The distance layer: a soft attention blob behind every card.
            Compositor-only — a fixed 100px box whose world footprint is a
            center-based translate+scale on ONE transform (position, size, and
            the goopy stretch all compose here); no layout props, no blur. The
            inner div holds the gradient + breathe so the stretch composes with
            (rather than replaces) the breathing pulse. */}
        {attentionEnabled && !glAttention && gazeBlob ? (
          <div
            className="gaze-blob"
            aria-hidden="true"
            style={{
              // Center the 100px box on the world focus point, then scale it to
              // the target footprint × the goopy stretch — all on one transform.
              transform:
                `translate3d(${gazeBlob.cx - GAZE_BLOB_SIZE / 2}px, ` +
                `${gazeBlob.cy - GAZE_BLOB_SIZE / 2}px, 0) ` +
                `scale(${(gazeBlob.width / GAZE_BLOB_SIZE) * gazeStretch.sx}, ` +
                `${(gazeBlob.height / GAZE_BLOB_SIZE) * gazeStretch.sy})`,
              // One motion clock: the blob glides on the gaze duration (flight ×
              // 1.25) with the flight easing — compositor-only, no repaint.
              transition: "transform var(--shuttle-motion-gaze-duration) var(--shuttle-motion-glide-ease)",
            }}
          >
            <div className="gaze-blob-fill" />
          </div>
        ) : null}
        {/* Under the expanded deck; collapsed neighboring decks stay isolated. */}
        {chainNodes.length > 1 && (
          hasComposedDecks ? Boolean(expandedDeckId) : deckLayoutMode !== "stack"
        ) ? (
          <RouteGraph
            nodes={chainNodes}
            scale={viewport.scale}
            activeSlideId={activeSlideId}
            animateChanges={!slideDrag.drag}
            draggedSlideId={slideDrag.drag?.slideId}
            tension={preview.tension}
            formingSlideId={preview.formingSlideId}
            ghostSlot={preview.ghostSlot}
          />
        ) : null}
        <SlideRenderer
          slides={preview.slides}
          activeSlideId={activeSlideId}
          activeDeckId={activeDeckId}
          framedSlideIds={framedSlideIds}
          deckLayoutMode={deckLayoutMode}
          expandedDeckId={expandedDeckId}
          focusedDeckId={focusedDeckId}
          attention={attention}
          settlingDeckId={settlingDeckId}
          onDeckSettleEnd={onDeckSettleEnd}
          draggingSlideId={slideDrag.drag?.slideId}
          routedSlideIds={routedSlideIds}
        />
      </div>
    </section>
  );
}
