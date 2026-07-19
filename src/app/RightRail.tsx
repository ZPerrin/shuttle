import type { ReactNode } from "react";
import type { SurfaceId } from "./useSurfaces";
import { Shelf } from "./Shelf";

type RightRailProps = {
  activeSurface: SurfaceId | null;
  onToggleSurface: (id: SurfaceId) => void;
  readoutPanel: ReactNode;
};

/** The right edge rail: a vertical readout tab peeking from the screen edge. */
export function RightRail({ activeSurface, onToggleSurface, readoutPanel }: RightRailProps) {
  return (
    <nav className="rail rail-right" aria-label="Readout rail">
      <Shelf
        label="READOUT"
        mnemonicIndex={0}
        edge="right"
        isOpen={activeSurface === "readout"}
        onToggle={() => onToggleSurface("readout")}
        panelId="readout-drawer"
        panelLabel="Canvas readout"
      >
        {readoutPanel}
      </Shelf>
    </nav>
  );
}
