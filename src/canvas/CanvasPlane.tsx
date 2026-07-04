import type { ViewportState } from "./viewport";
import type { SceneDefinition } from "../scenes/types";
import { SceneRenderer } from "../renderers/SceneRenderer";

type CanvasPlaneProps = {
  scenes: SceneDefinition[];
  viewport: ViewportState;
};

export function CanvasPlane({ scenes, viewport }: CanvasPlaneProps) {
  return (
    <section className="canvas-shell" aria-label="Infinite canvas">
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
