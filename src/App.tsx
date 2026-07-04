import { CanvasPlane } from "./canvas/CanvasPlane";
import { resetViewport } from "./canvas/viewport";
import { workbenchStory } from "./story/workbenchStory";

export function App() {
  return (
    <main className="app-shell" aria-label="Shuttle workbench">
      <CanvasPlane scenes={workbenchStory.scenes} viewport={resetViewport()} />
    </main>
  );
}
