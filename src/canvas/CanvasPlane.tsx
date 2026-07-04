import type { ViewportState } from "./viewport";
import type { SceneDefinition } from "../scenes/types";
import type { ViewportActions } from "./useViewportController";
import { useCanvasGestures } from "./useCanvasGestures";
import { SceneRenderer } from "../renderers/SceneRenderer";

type CanvasPlaneProps = {
  scenes: SceneDefinition[];
  viewport: ViewportState;
  gestureActions: Pick<ViewportActions, "pan" | "zoom">;
};

export function CanvasPlane({ scenes, viewport, gestureActions }: CanvasPlaneProps) {
  const gestureHandlers = useCanvasGestures(gestureActions);

  return (
    <section className="canvas-shell" aria-label="Infinite canvas" {...gestureHandlers}>
      <div
        className="canvas-plane"
        style={{
          transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.scale})`,
        }}
      >
        <SceneRenderer scenes={scenes} />
      </div>
    </section>
  );
}
