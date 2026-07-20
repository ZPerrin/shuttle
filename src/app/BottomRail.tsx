import type { ReactNode } from "react";
import type { SurfaceId } from "./useSurfaces";
import type { CommandId } from "./commands";
import type { ThemePreference } from "./theme";
import type { DeckArrangement } from "../canvas/deckLayout";
import { ShuttleMark } from "./ShuttleMark";
import { Shelf } from "./Shelf";

type BottomRailProps = {
  activeSurface: SurfaceId | null;
  onToggleSurface: (id: SurfaceId) => void;
  zoomPercent: number;
  onCommand: (id: CommandId) => void;
  theme: ThemePreference;
  arrangement: DeckArrangement;
  exportAvailable: boolean;
  commandPanel: ReactNode;
  settingsPanel: ReactNode;
  exportPanel: ReactNode;
};

/** The four deck arrangements, each a tiny glyph and its hotkey (1–4). */
const ARRANGE_OPTIONS: {
  id: DeckArrangement;
  command: CommandId;
  label: string;
  key: string;
  icon: ReactNode;
}[] = [
  {
    id: "stack",
    command: "arrange.stack",
    label: "Arrange decks in a column",
    key: "1",
    icon: (
      <svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
        <rect x="3" y="2" width="8" height="2.4" rx="1" fill="currentColor" />
        <rect x="3" y="5.8" width="8" height="2.4" rx="1" fill="currentColor" />
        <rect x="3" y="9.6" width="8" height="2.4" rx="1" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: "row",
    command: "arrange.row",
    label: "Arrange decks in a row",
    key: "2",
    icon: (
      <svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
        <rect x="2" y="3" width="2.4" height="8" rx="1" fill="currentColor" />
        <rect x="5.8" y="3" width="2.4" height="8" rx="1" fill="currentColor" />
        <rect x="9.6" y="3" width="2.4" height="8" rx="1" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: "grid",
    command: "arrange.grid",
    label: "Arrange decks in a grid",
    key: "3",
    icon: (
      <svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
        <rect x="2" y="2" width="4.5" height="4.5" rx="1" fill="currentColor" />
        <rect x="7.5" y="2" width="4.5" height="4.5" rx="1" fill="currentColor" />
        <rect x="2" y="7.5" width="4.5" height="4.5" rx="1" fill="currentColor" />
        <rect x="7.5" y="7.5" width="4.5" height="4.5" rx="1" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: "free",
    command: "arrange.free",
    label: "Restore the free (dragged) layout",
    key: "4",
    icon: (
      <svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
        <rect x="1.5" y="2.5" width="4" height="4" rx="1" fill="currentColor" />
        <rect x="8" y="1.5" width="4.5" height="4.5" rx="1" fill="currentColor" />
        <rect x="4" y="8" width="5" height="4.5" rx="1" fill="currentColor" />
      </svg>
    ),
  },
];

/** The bottom edge rail: settings mark tab, command tab, and a right-aligned cluster. */
export function BottomRail({
  activeSurface,
  onToggleSurface,
  zoomPercent,
  onCommand,
  theme,
  arrangement,
  exportAvailable,
  commandPanel,
  settingsPanel,
  exportPanel,
}: BottomRailProps) {
  return (
    <nav className="rail rail-bottom" aria-label="Chrome rail">
      <Shelf
        label={<ShuttleMark />}
        ariaLabel="Settings"
        edge="bottom"
        isOpen={activeSurface === "settings"}
        onToggle={() => onToggleSurface("settings")}
        panelId="settings-drawer"
        panelLabel="Settings"
      >
        {settingsPanel}
      </Shelf>
      <Shelf
        label="COMMAND"
        mnemonicIndex={0}
        edge="bottom"
        isOpen={activeSurface === "command"}
        onToggle={() => onToggleSurface("command")}
        panelId="command-index"
        panelLabel="Command index"
      >
        {commandPanel}
      </Shelf>
      {exportAvailable ? (
        <Shelf
          label="EXPORT"
          edge="bottom"
          isOpen={activeSurface === "export"}
          onToggle={() => onToggleSurface("export")}
          panelId="export-drawer"
          panelLabel="Export palette"
        >
          {exportPanel}
        </Shelf>
      ) : null}
      <div className="rail-arrange" role="group" aria-label="Deck arrangement">
        {ARRANGE_OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            className="rail-arrange-button"
            aria-label={`${option.label} (${option.key})`}
            aria-pressed={arrangement === option.id}
            data-active={arrangement === option.id ? "true" : undefined}
            onClick={() => onCommand(option.command)}
          >
            {option.icon}
          </button>
        ))}
      </div>
      <div className="rail-cluster">
        <button type="button" aria-label="Zoom out" onClick={() => onCommand("zoom.out")}>
          −
        </button>
        <button
          type="button"
          className="rail-zoom-readout"
          aria-label="Reset zoom"
          onClick={() => onCommand("canvas.reset")}
        >
          {zoomPercent}%
        </button>
        <button type="button" aria-label="Zoom in" onClick={() => onCommand("zoom.in")}>
          +
        </button>
        <button
          type="button"
          aria-label="Toggle dark mode"
          onClick={() => onCommand("chrome.theme.toggle")}
        >
          {theme === "dark" ? "☀" : "☾"}
        </button>
      </div>
    </nav>
  );
}
