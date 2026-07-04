import type { ViewportState } from "../canvas/viewport";

type WorkbenchChromeProps = {
  isVisible: boolean;
  activeSceneId: string;
  viewport: ViewportState;
};

function roundScale(scale: number): number {
  return Math.round(scale * 100) / 100;
}

export function WorkbenchChrome({ isVisible, activeSceneId, viewport }: WorkbenchChromeProps) {
  if (!isVisible) {
    return null;
  }

  return (
    <aside className="workbench-chrome" aria-label="Workbench chrome">
      <div className="workbench-chip">
        <span className="workbench-chip-label">Scene</span>
        <strong>{activeSceneId}</strong>
      </div>
      <dl className="workbench-stats">
        <div className="workbench-stat">
          <dt>X</dt>
          <dd>{Math.round(viewport.x)}</dd>
        </div>
        <div className="workbench-stat">
          <dt>Y</dt>
          <dd>{Math.round(viewport.y)}</dd>
        </div>
        <div className="workbench-stat">
          <dt>Scale</dt>
          <dd>{roundScale(viewport.scale)}</dd>
        </div>
      </dl>
    </aside>
  );
}
