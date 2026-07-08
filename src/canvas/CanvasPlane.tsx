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
} from "../workbench/canvasModel";
import { useCanvasGestures } from "./useCanvasGestures";
import { useSceneDrag } from "./useSceneDrag";
import { RouteRibbon } from "./RouteRibbon";
import { routeWaypoints } from "./routePath";
import { SceneRenderer } from "../renderers/SceneRenderer";

type CanvasPlaneProps = {
  scenes: SceneDefinition[];
  viewport: ViewportState;
  gestureActions: Pick<ViewportActions, "pan" | "zoom">;
  activeSceneId?: string;
  framedSceneIds?: string[];
  deckLayoutMode?: DeckLayoutMode;
  onSceneClick?: (sceneId: string) => void;
  onAttentionPointChange?: (point: { x: number; y: number }) => void;
  frames?: CameraFrame[];
  routeFrameIds?: string[];
  activeFrameId?: string;
  onRouteStopSelect?: (frameId: string) => void;
  onDeckReorder?: (orderedSceneIds: string[]) => void;
  onSceneReposition?: (sceneId: string, position: Point) => void;
};

export function CanvasPlane({
  scenes,
  viewport,
  gestureActions,
  activeSceneId,
  framedSceneIds,
  deckLayoutMode = "free",
  onSceneClick,
  onAttentionPointChange,
  frames = [],
  routeFrameIds = [],
  activeFrameId,
  onRouteStopSelect,
  onDeckReorder,
  onSceneReposition,
}: CanvasPlaneProps) {
  const gestureHandlers = useCanvasGestures(gestureActions);
  const scaleBand = scaleBandForScale(viewport.scale);
  const routedSceneIds = useMemo(() => {
    const framesById = new Map(frames.map((frame) => [frame.id, frame]));

    return routeFrameIds.flatMap((frameId) => framesById.get(frameId)?.sceneId ?? []);
  }, [frames, routeFrameIds]);

  // Card-level manipulation belongs to the zoomed-out map; zoomed in, the
  // card interior is the subject and presses pan as before.
  const isDragEnabled =
    deckLayoutMode !== "stack" && (scaleBand === "world" || scaleBand === "map");

  const sceneDrag = useSceneDrag({
    scenes,
    viewport,
    isEnabled: isDragEnabled,
    onDrop: (sceneId, position) => {
      if (routedSceneIds.includes(sceneId)) {
        const slots = routeSlotsForScenes({ scenes, routeSceneIds: routedSceneIds });

        onDeckReorder?.(
          previewDeckOrder({ slots, draggedSceneId: sceneId, dragPosition: position }),
        );
        return;
      }

      onSceneReposition?.(sceneId, position);
    },
  });

  // Transient drag preview: the dragged card tracks the pointer, its siblings
  // re-seat live onto preview slots, and the ribbon threads the preview
  // order. Committed state is untouched until the drop.
  const preview = useMemo(() => {
    const drag = sceneDrag.drag;

    if (!drag) {
      return { scenes, routeFrameIds };
    }

    if (!routedSceneIds.includes(drag.sceneId)) {
      return {
        scenes: scenes.map((scene) =>
          scene.id === drag.sceneId ? { ...scene, x: drag.position.x, y: drag.position.y } : scene,
        ),
        routeFrameIds,
      };
    }

    const slots = routeSlotsForScenes({ scenes, routeSceneIds: routedSceneIds });
    const order = previewDeckOrder({
      slots,
      draggedSceneId: drag.sceneId,
      dragPosition: drag.position,
    });
    const seated = reseatScenesForOrder({ scenes, slots, orderedSceneIds: order });
    const frameIdBySceneId = new Map(frames.map((frame) => [frame.sceneId, frame.id]));

    return {
      scenes: seated.map((scene) =>
        scene.id === drag.sceneId ? { ...scene, x: drag.position.x, y: drag.position.y } : scene,
      ),
      routeFrameIds: order.flatMap((sceneId) => frameIdBySceneId.get(sceneId) ?? []),
    };
  }, [frames, routeFrameIds, routedSceneIds, sceneDrag.drag, scenes]);

  const waypoints = useMemo(() => {
    return routeWaypoints({
      frames,
      routeFrameIds: preview.routeFrameIds,
      scenes: preview.scenes,
    });
  }, [frames, preview]);

  const activeWaypointIndex = activeFrameId ? preview.routeFrameIds.indexOf(activeFrameId) : -1;

  function noteAttentionPoint(event: ReactMouseEvent<HTMLElement> | ReactPointerEvent<HTMLElement>) {
    onAttentionPointChange?.({
      x: event.clientX,
      y: event.clientY,
    });
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLElement>) {
    noteAttentionPoint(event);

    if (sceneDrag.onScenePointerDown(event)) {
      return;
    }

    gestureHandlers.onPointerDown(event);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLElement>) {
    noteAttentionPoint(event);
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

    const sceneElement = event.target.closest<HTMLElement>("[data-scene-id]");
    const sceneId = sceneElement?.dataset.sceneId;

    if (sceneId) {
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
      onMouseMove={noteAttentionPoint}
      onClick={handleClick}
    >
      <div
        className="canvas-plane"
        style={{
          transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.scale})`,
        } as CSSProperties}
      >
        {/* Under the scene cards: long path crossings hide beneath scenes and
            emerge between them. Stacked scenes make the path meaningless. */}
        {deckLayoutMode !== "stack" && waypoints.length > 0 ? (
          <RouteRibbon
            waypoints={waypoints}
            activeIndex={activeWaypointIndex}
            scale={viewport.scale}
            animateChanges={!sceneDrag.drag}
            onWaypointClick={onRouteStopSelect}
          />
        ) : null}
        <SceneRenderer
          scenes={preview.scenes}
          activeSceneId={activeSceneId}
          framedSceneIds={framedSceneIds}
          deckLayoutMode={deckLayoutMode}
          draggingSceneId={sceneDrag.drag?.sceneId}
        />
      </div>
    </section>
  );
}
