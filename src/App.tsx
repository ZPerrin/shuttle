import { CanvasPlane } from "./canvas/CanvasPlane";
import { useViewportController } from "./canvas/useViewportController";
import { workbenchStory } from "./story/workbenchStory";

export function App() {
  const { viewport, actions } = useViewportController();

  return (
    <main className="app-shell" aria-label="Shuttle workbench">
      <CanvasPlane scenes={workbenchStory.scenes} viewport={viewport} gestureActions={actions} />
    </main>
  );
}
