import type { ViewportState } from "../canvas/viewport";
import type { DeckLayoutMode } from "../canvas/deckLayout";

type AppChromeProps = {
  isVisible: boolean;
  isCommandPaletteOpen?: boolean;
  onCommandPaletteToggle?: () => void;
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

/** The brand mark: a boat shuttle in profile; body follows the chrome's ink. */
function ShuttleMark() {
  return (
    <svg
      className="app-brand-mark"
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <g transform="translate(32 32) scale(0.9) rotate(-24) translate(-32 -32)">
        <path
          fill="currentColor"
          fillRule="evenodd"
          d="M-2.13 29.51 C3.44 25.2, 10.39 24, 20.32 24 L43.68 24 C53.61 24, 60.56 25.2, 66.13 29.51 Q68.5 31.35, 68.5 31.94 L68.5 32.07 Q68.5 32.65, 66.13 34.49 C60.56 38.8, 53.61 40, 43.68 40 L20.32 40 C10.39 40, 3.44 38.8, -2.13 34.49 Q-4.5 32.65, -4.5 32.07 L-4.5 31.94 Q-4.5 31.35, -2.13 29.51 Z M20.51 27.8 h22.99 a4.2 4.2 0 0 1 0 8.4 h-22.99 a4.2 4.2 0 0 1 0 -8.4 Z"
        />
        <path
          d="M16.31 32 h31.39"
          stroke="currentColor"
          fill="none"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <rect x="20.25" y="29" width="23.5" height="6" rx="1.92" fill="#1399b4" />
      </g>
    </svg>
  );
}

export function AppChrome({
  isVisible,
  isCommandPaletteOpen = false,
  onCommandPaletteToggle,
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
}: AppChromeProps) {
  if (!isVisible) {
    return null;
  }

  const routeLabel = routeTotal > 0 ? `${routeIndex + 1}/${routeTotal}` : "0/0";

  return (
    <aside
      className="app-chrome"
      aria-label="App chrome"
      data-testid="canvas-state-readout"
    >
      <div className="app-primary">
        <ShuttleMark />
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
        <button
          type="button"
          className="command-palette-button"
          aria-label="Commands C"
          aria-controls="command-palette"
          aria-expanded={isCommandPaletteOpen}
          onClick={onCommandPaletteToggle}
        >
          <span>Commands</span>
          <kbd>C</kbd>
        </button>
      </div>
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
    </aside>
  );
}
