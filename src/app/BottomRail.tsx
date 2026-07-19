import type { ReactNode } from "react";
import type { SurfaceId } from "./useSurfaces";
import type { CommandId } from "./commands";
import type { ThemePreference } from "./theme";
import { ShuttleMark } from "./ShuttleMark";
import { Shelf } from "./Shelf";

type BottomRailProps = {
  activeSurface: SurfaceId | null;
  onToggleSurface: (id: SurfaceId) => void;
  zoomPercent: number;
  onCommand: (id: CommandId) => void;
  theme: ThemePreference;
  commandPanel: ReactNode;
  settingsPanel: ReactNode;
};

/** The bottom edge rail: settings mark tab, command tab, and a right-aligned cluster. */
export function BottomRail({
  activeSurface,
  onToggleSurface,
  zoomPercent,
  onCommand,
  theme,
  commandPanel,
  settingsPanel,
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
