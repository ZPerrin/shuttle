import type { SurfaceId } from "./useSurfaces";
import { ShuttleMark } from "./ShuttleMark";
import { ShelfTab } from "./Shelf";

type BottomRailProps = {
  activeSurface: SurfaceId | null;
  onToggleSurface: (id: SurfaceId) => void;
};

/** The bottom edge rail: brand handle, command tab, and a right-aligned cluster. */
export function BottomRail({ activeSurface, onToggleSurface }: BottomRailProps) {
  return (
    <nav className="rail rail-bottom" aria-label="Chrome rail">
      <button
        type="button"
        className="rail-mark-handle"
        aria-label="Settings"
        onClick={() => onToggleSurface("settings")}
      >
        <ShuttleMark />
      </button>
      <ShelfTab
        label="COMMAND"
        mnemonicIndex={0}
        edge="bottom"
        isOpen={activeSurface === "command"}
        onToggle={() => onToggleSurface("command")}
        controlsId="command-index"
      />
      <div className="rail-cluster" />
    </nav>
  );
}
