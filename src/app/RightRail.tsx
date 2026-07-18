import type { SurfaceId } from "./useSurfaces";
import { ShelfTab } from "./Shelf";

type RightRailProps = {
  activeSurface: SurfaceId | null;
  onToggleSurface: (id: SurfaceId) => void;
};

/** The right edge rail: a vertical readout tab peeking from the screen edge. */
export function RightRail({ activeSurface, onToggleSurface }: RightRailProps) {
  return (
    <nav className="rail rail-right" aria-label="Readout rail">
      <ShelfTab
        label="READOUT"
        mnemonicIndex={0}
        edge="right"
        isOpen={activeSurface === "readout"}
        onToggle={() => onToggleSurface("readout")}
        controlsId="readout-drawer"
      />
    </nav>
  );
}
