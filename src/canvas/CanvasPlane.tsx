import { useMemo } from "react";
import type {
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import type { Point, ViewportState } from "./viewport";
import type { SceneDefinition } from "../scenes/types";
import type { ViewportActions } from "./useViewportController";
import {
  previewDeckOrder,
  reseatScenesForOrder,
  routeSlotsForScenes,
  scaleBandForScale,
  type CameraFrame,
  type DeckLayoutMode,
  type RouteSlot,
} from "../workbench/canvasModel";
import {
  CHAIN_TETHER_RADIUS,
  chainInsertionIndex,
  distanceToNearestCenter,
  type ChainNode,
} from "./chainGeometry";
import { useCanvasGestures } from "./useCanvasGestures";
import { useSceneDrag } from "./useSceneDrag";
import { RouteGraph } from "./RouteGraph";
import { SceneRenderer } from "../renderers/SceneRenderer";

type CanvasPlaneProps = {
  scenes: SceneDefinition[];
  viewport: ViewportState;
  gestureActions: Pick<ViewportActions, "pan" | "zoom">;
  activeSceneId?: string;
  activeDeckId?: string;
  framedSceneIds?: string[];
  deckLayoutMode?: DeckLayoutMode;
  expandedDeckId?: string | null;
  onSceneClick?: (sceneId: string) => void;
  onDeckHover?: (deckId: string | null) => void;
  onDeckActivate?: (deckId: string) => void;
  onAttentionPointChange?: (point: { x: number; y: number }) => void;
  frames?: CameraFrame[];
  routeFrameIds?: string[];
  onDeckReorder?: (orderedSceneIds: string[]) => void;
  onOrphanScene?: (sceneId: string, position: Point) => void;
  onInsertScene?: (sceneId: string, index: number, position: Point) => void;
  onSceneReposition?: (sceneId: string, position: Point) => void;
};

type DragClassification =
  | { mode: "reorder"; order: string[]; slots: RouteSlot[]; tension: number }
  | { mode: "orphaning"; tension: number }
  | { mode: "inserting"; index: number }
  | { mode: "free" };

const INTERACTIVE_SCENE_TARGET =
  'a, button, input, select, textarea, label, [contenteditable="true"], [role="button"], [role="link"], [role="slider"]';

export function CanvasPlane({
  scenes,
  viewport,
  gestureActions,
  activeSceneId,
  activeDeckId,
  framedSceneIds,
  deckLayoutMode = "free",
  expandedDeckId,
  onSceneClick,
  onDeckHover,
  onDeckActivate,
  onAttentionPointChange,
  frames = [],
  routeFrameIds = [],
  onDeckReorder,
  onOrphanScene,
  onInsertScene,
  onSceneReposition,
}: CanvasPlaneProps) {
  const gestureHandlers = useCanvasGestures(gestureActions);
  const scaleBand = scaleBandForScale(viewport.scale);
  const hasComposedDecks = scenes.some((scene) => scene.deckId);
  const routedSceneIds = useMemo(() => {
    const framesById = new Map(frames.map((frame) => [frame.id, frame]));
    const scenesById = new Map(scenes.map((scene) => [scene.id, scene]));
    const allRoutedSceneIds = routeFrameIds.flatMap(
      (frameId) => framesById.get(frameId)?.sceneId ?? [],
    );

    if (!hasComposedDecks) {
      return allRoutedSceneIds;
    }

    if (!expandedDeckId) {
      return [];
    }

    return allRoutedSceneIds.filter(
      (sceneId) => scenesById.get(sceneId)?.deckId === expandedDeckId,
    );
  }, [expandedDeckId, frames, hasComposedDecks, routeFrameIds, scenes]);
  const framedSceneIdSet = useMemo(() => {
    return new Set(frames.map((frame) => frame.sceneId));
  }, [frames]);

  function layoutModeForScene(sceneId: string): DeckLayoutMode {
    const scene = scenes.find((candidate) => candidate.id === sceneId);

    if (!scene?.deckId) {
      return deckLayoutMode;
    }

    return expandedDeckId === scene.deckId ? "unstacked" : "stack";
  }

  // Card-level review belongs to the zoomed-out map. Collapsed stacks can be
  // opened there, while spatial dragging remains reserved for expanded cards.
  const isMapScale = scaleBand === "world" || scaleBand === "map";
  const isDragEnabled = isMapScale;

  /**
   * Where a drag would land, from geometry alone: within the tether a routed
   * card reorders and a framed orphan splices in; beyond it a routed card
   * breaks loose and anything else is a plain reposition.
   */
  function classifyDrag(drag: { sceneId: string; position: Point }): DragClassification {
    const dragged = scenes.find((scene) => scene.id === drag.sceneId);

    if (!dragged) {
      return { mode: "free" };
    }

    const draggedCenter = {
      x: drag.position.x + dragged.width / 2,
      y: drag.position.y + dragged.height / 2,
    };
    const isRouted = routedSceneIds.includes(drag.sceneId);
    const scenesById = new Map(scenes.map((scene) => [scene.id, scene]));
    const otherCenters = routedSceneIds
      .filter((sceneId) => sceneId !== drag.sceneId)
      .flatMap((sceneId) => {
        const scene = scenesById.get(sceneId);

        return scene ? [{ x: scene.x + scene.width / 2, y: scene.y + scene.height / 2 }] : [];
      });
    const distance = distanceToNearestCenter({ centers: otherCenters, position: draggedCenter });
    const withinTether = distance <= CHAIN_TETHER_RADIUS;

    if (isRouted && withinTether) {
      const slots = routeSlotsForScenes({ scenes, routeSceneIds: routedSceneIds });

      return {
        mode: "reorder",
        order: previewDeckOrder({ slots, draggedSceneId: drag.sceneId, dragPosition: drag.position }),
        slots,
        tension: Math.max(0, Math.min(1, distance / CHAIN_TETHER_RADIUS)),
      };
    }

    if (isRouted) {
      return { mode: "orphaning", tension: 1 };
    }

    if (framedSceneIdSet.has(drag.sceneId) && withinTether) {
      return {
        mode: "inserting",
        index: chainInsertionIndex({ centers: otherCenters, position: draggedCenter }),
      };
    }

    return { mode: "free" };
  }

  const sceneDrag = useSceneDrag({
    scenes,
    viewport,
    isEnabled: isDragEnabled,
    onDrop: (sceneId, position) => {
      if (layoutModeForScene(sceneId) === "stack") {
        onSceneReposition?.(sceneId, position);
        return;
      }

      const outcome = classifyDrag({ sceneId, position });

      if (outcome.mode === "reorder") {
        onDeckReorder?.(outcome.order);
        return;
      }

      if (outcome.mode === "orphaning") {
        onOrphanScene?.(sceneId, position);
        return;
      }

      if (outcome.mode === "inserting") {
        onInsertScene?.(sceneId, outcome.index, position);
        return;
      }

      onSceneReposition?.(sceneId, position);
    },
  });

  // Transient drag preview: the dragged card tracks the pointer while the
  // chain previews the drop outcome — siblings re-seat for a reorder, the
  // chain seals when a card is pulled past the tether, forming edges preview
  // a splice. Committed state is untouched until the drop.
  const preview = useMemo(() => {
    const drag = sceneDrag.drag;

    if (!drag) {
      return {
        scenes,
        chainSceneIds: routedSceneIds,
        tension: 0,
        ghostSlot: null as { x: number; y: number; width: number; height: number } | null,
        formingSceneId: undefined as string | undefined,
      };
    }

    const withDragOverride = (list: SceneDefinition[]) =>
      list.map((scene) =>
        scene.id === drag.sceneId ? { ...scene, x: drag.position.x, y: drag.position.y } : scene,
      );

    if (layoutModeForScene(drag.sceneId) === "stack") {
      const draggedScene = scenes.find((scene) => scene.id === drag.sceneId);
      const delta = draggedScene
        ? {
            x: drag.position.x - draggedScene.x,
            y: drag.position.y - draggedScene.y,
          }
        : { x: 0, y: 0 };

      return {
        // A collapsed deck is one draggable object. Preserve every card's
        // relative stack offset during the transient preview so coordinate-
        // based lead selection cannot promote a buried card mid-drag.
        scenes: scenes.map((scene) =>
          scene.deckId === draggedScene?.deckId
            ? { ...scene, x: scene.x + delta.x, y: scene.y + delta.y }
            : scene,
        ),
        chainSceneIds: routedSceneIds,
        tension: 0,
        ghostSlot: null,
        formingSceneId: undefined,
      };
    }

    const outcome = classifyDrag(drag);

    if (outcome.mode === "reorder") {
      const seated = reseatScenesForOrder({
        scenes,
        slots: outcome.slots,
        orderedSceneIds: outcome.order,
      });
      const dragged = scenes.find((scene) => scene.id === drag.sceneId);
      const ghost = outcome.slots[outcome.order.indexOf(drag.sceneId)];

      return {
        scenes: withDragOverride(seated),
        chainSceneIds: outcome.order,
        tension: outcome.tension,
        ghostSlot:
          ghost && dragged
            ? { x: ghost.x, y: ghost.y, width: dragged.width, height: dragged.height }
            : null,
        formingSceneId: undefined,
      };
    }

    if (outcome.mode === "orphaning") {
      const remaining = routedSceneIds.filter((sceneId) => sceneId !== drag.sceneId);
      const slots = routeSlotsForScenes({ scenes, routeSceneIds: routedSceneIds });
      const seated = reseatScenesForOrder({ scenes, slots, orderedSceneIds: remaining });

      return {
        scenes: withDragOverride(seated),
        chainSceneIds: remaining,
        tension: outcome.tension,
        ghostSlot: null,
        formingSceneId: undefined,
      };
    }

    if (outcome.mode === "inserting") {
      const chain = [...routedSceneIds];

      chain.splice(outcome.index, 0, drag.sceneId);

      return {
        scenes: withDragOverride(scenes),
        chainSceneIds: chain,
        tension: 0,
        ghostSlot: null,
        formingSceneId: drag.sceneId,
      };
    }

    return {
      scenes: withDragOverride(scenes),
      chainSceneIds: routedSceneIds,
      tension: 0,
      ghostSlot: null,
      formingSceneId: undefined,
    };
    // classifyDrag reads only values already listed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    deckLayoutMode,
    expandedDeckId,
    frames,
    routeFrameIds,
    routedSceneIds,
    sceneDrag.drag,
    scenes,
  ]);

  const chainNodes = useMemo(() => {
    const scenesById = new Map(preview.scenes.map((scene) => [scene.id, scene]));

    return preview.chainSceneIds.flatMap((sceneId) => {
      const scene = scenesById.get(sceneId);

      return scene
        ? [{ sceneId: scene.id, x: scene.x, y: scene.y, width: scene.width, height: scene.height }]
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

    if (sceneDrag.onScenePointerDown(event)) {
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
    sceneDrag.onPointerMove(event);
    // Unclaimed pointers still pan: the gesture hook only tracks pointers it
    // saw go down, so forwarding is safe either way.
    gestureHandlers.onPointerMove(event);
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLElement>) {
    sceneDrag.onPointerUp(event);
    gestureHandlers.onPointerUp(event);
  }

  function handlePointerCancel(event: ReactPointerEvent<HTMLElement>) {
    sceneDrag.onPointerCancel(event);
    gestureHandlers.onPointerCancel(event);
  }

  function handleClick(event: ReactMouseEvent<HTMLElement>) {
    noteAttentionPoint(event);

    if (sceneDrag.consumeClickSuppression()) {
      return;
    }

    if (!(event.target instanceof Element)) {
      return;
    }

    // At map scale the card itself opens the stage, but controls embedded in
    // the scene keep their native click behavior. Zoomed-in scene content is
    // the subject, so it never acquires a card-level click action.
    if (!isMapScale || event.target.closest(INTERACTIVE_SCENE_TARGET)) {
      return;
    }

    const sceneElement = event.target.closest<HTMLElement>("[data-scene-id]");
    const sceneId = sceneElement?.dataset.sceneId;

    if (sceneId) {
      const deckId = sceneElement?.dataset.deckId;

      if (deckId) {
        onDeckActivate?.(deckId);
      }
      onSceneClick?.(sceneId);
    }
  }

  return (
    <section
      className="canvas-shell"
      aria-label="Infinite canvas"
      onWheel={gestureHandlers.onWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={() => onDeckHover?.(null)}
      onMouseMove={noteAttentionPoint}
      onClick={handleClick}
    >
      <div
        className="canvas-plane"
        style={{
          transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.scale})`,
        } as CSSProperties}
      >
        {/* Under the expanded deck; collapsed neighboring decks stay isolated. */}
        {chainNodes.length > 1 && (
          hasComposedDecks ? Boolean(expandedDeckId) : deckLayoutMode !== "stack"
        ) ? (
          <RouteGraph
            nodes={chainNodes}
            scale={viewport.scale}
            activeSceneId={activeSceneId}
            animateChanges={!sceneDrag.drag}
            draggedSceneId={sceneDrag.drag?.sceneId}
            tension={preview.tension}
            formingSceneId={preview.formingSceneId}
            ghostSlot={preview.ghostSlot}
          />
        ) : null}
        <SceneRenderer
          scenes={preview.scenes}
          activeSceneId={activeSceneId}
          activeDeckId={activeDeckId}
          framedSceneIds={framedSceneIds}
          deckLayoutMode={deckLayoutMode}
          expandedDeckId={expandedDeckId}
          draggingSceneId={sceneDrag.drag?.sceneId}
          routedSceneIds={routedSceneIds}
        />
      </div>
    </section>
  );
}
