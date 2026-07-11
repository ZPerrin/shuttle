import type { ViewportState } from "../canvas/viewport";
import type { DeckLayoutMode, ScaleBand } from "../workbench/canvasModel";

type WorkbenchChromeProps = {
  isVisible: boolean;
  isCommandIndexOpen?: boolean;
  onCommandIndexToggle?: () => void;
  presentationId: string;
  activeDeckId?: string;
  activeDeckTitle?: string;
  activeDeckSceneIndex?: number;
  activeDeckSceneTotal?: number;
  isDeckHoverContext?: boolean;
  activeSceneId: string;
  activeFrameId?: string;
  routeIndex: number;
  routeTotal: number;
  deckLayoutMode?: DeckLayoutMode;
  scaleBand: ScaleBand;
  viewport: ViewportState;
  persistStatus?: "off" | "on" | "error";
};

function roundScale(scale: number): number {
  return Math.round(scale * 100) / 100;
}

export function WorkbenchChrome({
  isVisible,
  isCommandIndexOpen = false,
  onCommandIndexToggle,
  presentationId,
  activeDeckId,
  activeDeckTitle,
  activeDeckSceneIndex = 0,
  activeDeckSceneTotal = 0,
  isDeckHoverContext = false,
  activeSceneId,
  activeFrameId,
  routeIndex,
  routeTotal,
  deckLayoutMode = "free",
  scaleBand,
  viewport,
  persistStatus = "off",
}: WorkbenchChromeProps) {
  if (!isVisible) {
    return null;
  }

  const routeLabel = routeTotal > 0 ? `${routeIndex + 1}/${routeTotal}` : "0/0";

  return (
    <aside
      className="workbench-chrome"
      aria-label="Workbench chrome"
      data-testid="canvas-state-readout"
    >
      <div className="workbench-primary">
        <div className="workbench-chip">
          <span className="workbench-chip-label">Presentation</span>
          <strong>{presentationId}</strong>
        </div>
        {activeDeckId ? (
          <div className="workbench-chip workbench-active-deck" data-hover-context={isDeckHoverContext}>
            <span className="workbench-chip-label">
              {isDeckHoverContext ? "Deck under pointer" : "Active deck"}
            </span>
            <strong>{activeDeckTitle ?? activeDeckId}</strong>
            <span className="workbench-chip-meta">{activeDeckId}</span>
          </div>
        ) : null}
        <button
          type="button"
          className="workbench-command-button"
          aria-label="Commands C"
          aria-controls="command-palette"
          aria-expanded={isCommandIndexOpen}
          onClick={onCommandIndexToggle}
        >
          <span>Commands</span>
          <kbd>C</kbd>
        </button>
      </div>
      <dl className="workbench-stats">
        <div className="workbench-stat workbench-stat-wide">
          <dt>Scene</dt>
          <dd>{activeSceneId}</dd>
        </div>
        <div className="workbench-stat workbench-stat-wide">
          <dt>Frame</dt>
          <dd>{activeFrameId ?? "unframed"}</dd>
        </div>
        <div className="workbench-stat">
          <dt>Route</dt>
          <dd>{routeLabel}</dd>
        </div>
        {activeDeckId ? (
          <div className="workbench-stat">
            <dt>Slides</dt>
            <dd>
              {activeDeckSceneTotal > 0
                ? `${activeDeckSceneIndex + 1}/${activeDeckSceneTotal}`
                : "0/0"}
            </dd>
          </div>
        ) : null}
        <div className="workbench-stat">
          <dt>Layout</dt>
          <dd>{deckLayoutMode}</dd>
        </div>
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
        <div className="workbench-stat">
          <dt>Band</dt>
          <dd>{scaleBand}</dd>
        </div>
        <div className="workbench-stat">
          <dt>Persist</dt>
          <dd>{persistStatus}</dd>
        </div>
      </dl>
    </aside>
  );
}
