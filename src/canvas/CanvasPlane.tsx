import type {
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import type { ViewportState } from "./viewport";
import type { SceneDefinition } from "../scenes/types";
import type { ViewportActions } from "./useViewportController";
import type { DeckLayoutMode } from "../workbench/canvasModel";
import { useCanvasGestures } from "./useCanvasGestures";
import { RouteRibbon } from "./RouteRibbon";
import type { RouteWaypoint } from "./routePath";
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
  routeWaypoints?: RouteWaypoint[];
  routeActiveIndex?: number;
  onRouteStopSelect?: (frameId: string) => void;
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
  routeWaypoints,
  routeActiveIndex,
  onRouteStopSelect,
}: CanvasPlaneProps) {
  const gestureHandlers = useCanvasGestures(gestureActions);

  function noteAttentionPoint(event: ReactMouseEvent<HTMLElement> | ReactPointerEvent<HTMLElement>) {
    onAttentionPointChange?.({
      x: event.clientX,
      y: event.clientY,
    });
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLElement>) {
    noteAttentionPoint(event);
    gestureHandlers.onPointerDown(event);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLElement>) {
    noteAttentionPoint(event);
    gestureHandlers.onPointerMove(event);
  }

  function handleClick(event: ReactMouseEvent<HTMLElement>) {
    noteAttentionPoint(event);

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
      {...gestureHandlers}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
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
        {deckLayoutMode !== "stack" && routeWaypoints && routeWaypoints.length > 0 ? (
          <RouteRibbon
            waypoints={routeWaypoints}
            activeIndex={routeActiveIndex ?? 0}
            scale={viewport.scale}
            onWaypointClick={onRouteStopSelect}
          />
        ) : null}
        <SceneRenderer
          scenes={scenes}
          activeSceneId={activeSceneId}
          framedSceneIds={framedSceneIds}
          deckLayoutMode={deckLayoutMode}
        />
      </div>
    </section>
  );
}
