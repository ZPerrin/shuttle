import type {
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import type { ViewportState } from "./viewport";
import type { SceneDefinition } from "../scenes/types";
import type { ViewportActions } from "./useViewportController";
import { useCanvasGestures } from "./useCanvasGestures";
import { SceneRenderer } from "../renderers/SceneRenderer";

type CanvasPlaneProps = {
  scenes: SceneDefinition[];
  viewport: ViewportState;
  gestureActions: Pick<ViewportActions, "pan" | "zoom">;
  activeSceneId?: string;
  framedSceneIds?: string[];
  onAttentionPointChange?: (point: { x: number; y: number }) => void;
};

export function CanvasPlane({
  scenes,
  viewport,
  gestureActions,
  activeSceneId,
  framedSceneIds,
  onAttentionPointChange,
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

  return (
    <section
      className="canvas-shell"
      aria-label="Infinite canvas"
      {...gestureHandlers}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onMouseMove={noteAttentionPoint}
      onClick={noteAttentionPoint}
    >
      <div
        className="canvas-plane"
        style={{
          transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.scale})`,
        } as CSSProperties}
      >
        <SceneRenderer
          scenes={scenes}
          activeSceneId={activeSceneId}
          framedSceneIds={framedSceneIds}
        />
      </div>
    </section>
  );
}
