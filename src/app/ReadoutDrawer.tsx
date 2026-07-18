import type { ViewportState } from "../canvas/viewport";
import type { DeckLayoutMode } from "../canvas/deckLayout";
import { Drawer } from "./Shelf";

type ReadoutDrawerProps = {
  isOpen: boolean;
  presentationId: string;
  activeDeckId?: string;
  activeDeckTitle?: string;
  activeDeckSlideIndex?: number;
  activeDeckSlideTotal?: number;
  isDeckHoverContext?: boolean;
  activeSlideId: string;
  activeFrameId?: string;
  routeIndex: number;
  routeTotal: number;
  deckLayoutMode?: DeckLayoutMode;
  viewport: ViewportState;
  persistStatus?: "off" | "on" | "error";
};

function roundScale(scale: number): number {
  return Math.round(scale * 100) / 100;
}

/** The right-edge drawer carrying the canvas readout as a thin vertical column. */
export function ReadoutDrawer({
  isOpen,
  presentationId,
  activeDeckId,
  activeDeckTitle,
  activeDeckSlideIndex = 0,
  activeDeckSlideTotal = 0,
  isDeckHoverContext = false,
  activeSlideId,
  activeFrameId,
  routeIndex,
  routeTotal,
  deckLayoutMode = "free",
  viewport,
  persistStatus = "off",
}: ReadoutDrawerProps) {
  const routeLabel = routeTotal > 0 ? `${routeIndex + 1}/${routeTotal}` : "0/0";

  return (
    <Drawer id="readout-drawer" edge="right" isOpen={isOpen} label="Canvas readout">
      <div className="readout-drawer-body" data-testid="canvas-state-readout">
        <div className="app-chip">
          <span className="app-chip-label">Presentation</span>
          <strong>{presentationId}</strong>
        </div>
        {activeDeckId ? (
          <div className="app-chip app-active-deck" data-hover-context={isDeckHoverContext}>
            <span className="app-chip-label">
              {isDeckHoverContext ? "Deck under pointer" : "Active deck"}
            </span>
            <strong>{activeDeckTitle ?? activeDeckId}</strong>
            <span className="app-chip-meta">{activeDeckId}</span>
          </div>
        ) : null}
        <dl className="app-stats">
          <div className="app-stat app-stat-wide">
            <dt>Slide</dt>
            <dd>{activeSlideId}</dd>
          </div>
          <div className="app-stat app-stat-wide">
            <dt>Frame</dt>
            <dd>{activeFrameId ?? "unframed"}</dd>
          </div>
          <div className="app-stat">
            <dt>Route</dt>
            <dd>{routeLabel}</dd>
          </div>
          {activeDeckId ? (
            <div className="app-stat">
              <dt>Slides</dt>
              <dd>
                {activeDeckSlideTotal > 0
                  ? `${activeDeckSlideIndex + 1}/${activeDeckSlideTotal}`
                  : "0/0"}
              </dd>
            </div>
          ) : null}
          <div className="app-stat">
            <dt>Layout</dt>
            <dd>{deckLayoutMode}</dd>
          </div>
          <div className="app-stat">
            <dt>X</dt>
            <dd>{Math.round(viewport.x)}</dd>
          </div>
          <div className="app-stat">
            <dt>Y</dt>
            <dd>{Math.round(viewport.y)}</dd>
          </div>
          <div className="app-stat">
            <dt>Scale</dt>
            <dd>{roundScale(viewport.scale)}</dd>
          </div>
          <div className="app-stat">
            <dt>Persist</dt>
            <dd>{persistStatus}</dd>
          </div>
        </dl>
      </div>
    </Drawer>
  );
}
