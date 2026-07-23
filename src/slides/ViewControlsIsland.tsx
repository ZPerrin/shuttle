import "./ViewControlsIsland.css";

export type ViewControlsIslandProps = {
  zoomPercent: number;
  theme: "light" | "dark";
  onZoomOut: () => void;
  onZoomIn: () => void;
  onReset: () => void;
  onToggleTheme: () => void;
};

const keepLocal = (event: { stopPropagation(): void }) => event.stopPropagation();

/**
 * The bottom-left zoom/theme island. Shared verbatim between the diagram
 * preview and the author overlay so both surfaces speak one visual
 * language — see DiagramSlide.tsx and DrawingSurface.tsx for the two call
 * sites, each wiring the callbacks to its own zoom/theme state.
 *
 * Browser-safe: no Excalidraw imports here, so mounting this inside the
 * author overlay doesn't change what the shipped preview bundle pulls in.
 * Dark styling is keyed off `data-theme` on THIS component's own root
 * (rather than an ancestor `.diagram-slide[data-diagram-theme]` selector),
 * because the author overlay has no `.diagram-slide` ancestor to hang that
 * off of.
 */
export function ViewControlsIsland({
  zoomPercent,
  theme,
  onZoomOut,
  onZoomIn,
  onReset,
  onToggleTheme,
}: ViewControlsIslandProps) {
  return (
    <div
      className="diagram-slide-view-controls"
      data-theme={theme}
      aria-label="Diagram view controls"
      onPointerDown={keepLocal}
      onClick={keepLocal}
    >
      <button onClick={onZoomOut} aria-label="Zoom out">
        −
      </button>
      <button className="diagram-slide-zoom-readout" onClick={onReset} aria-label="Reset diagram view">
        {zoomPercent}%
      </button>
      <button onClick={onZoomIn} aria-label="Zoom in">
        +
      </button>
      <button
        className="diagram-slide-theme-toggle"
        onClick={onToggleTheme}
        aria-label={`Switch diagram to ${theme === "dark" ? "light" : "dark"} theme`}
        aria-pressed={theme === "light"}
      >
        {theme === "dark" ? "☼" : "◐"}
      </button>
    </div>
  );
}
