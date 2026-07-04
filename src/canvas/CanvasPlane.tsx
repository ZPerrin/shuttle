import type { CSSProperties, MouseEvent as ReactMouseEvent } from "react";
import type { ViewportState } from "./viewport";
import type { SceneDefinition } from "../scenes/types";
import type { ViewportActions } from "./useViewportController";
import type { CanvasMotionName } from "../workbench/canvasModel";
import { useCanvasGestures } from "./useCanvasGestures";
import { SceneRenderer } from "../renderers/SceneRenderer";

type CanvasPlaneProps = {
  scenes: SceneDefinition[];
  viewport: ViewportState;
  gestureActions: Pick<ViewportActions, "pan" | "zoom">;
  activeSceneId?: string;
  framedSceneIds?: string[];
  motion?: CanvasMotionName;
  onAttentionPointChange?: (point: { x: number; y: number }) => void;
};

const motionDurations: Record<CanvasMotionName, string> = {
  snap: "120ms",
  glide: "360ms",
  drift: "900ms",
};

export function CanvasPlane({
  scenes,
  viewport,
  gestureActions,
  activeSceneId,
  framedSceneIds,
  motion = "glide",
  onAttentionPointChange,
}: CanvasPlaneProps) {
  const gestureHandlers = useCanvasGestures(gestureActions);

  function handleClick(event: ReactMouseEvent<HTMLElement>) {
    onAttentionPointChange?.({
      x: event.clientX,
      y: event.clientY,
    });
  }

  return (
    <section
      className="canvas-shell"
      aria-label="Infinite canvas"
      {...gestureHandlers}
      onClick={handleClick}
    >
      <div
        className="canvas-plane"
        style={{
          "--canvas-motion-duration": motionDurations[motion],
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
