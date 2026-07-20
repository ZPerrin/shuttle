import type { ReactNode } from "react";
import type { SurfaceId } from "./useSurfaces";
import { Shelf } from "./Shelf";

type RightRailProps = {
  activeSurface: SurfaceId | null;
  onToggleSurface: (id: SurfaceId) => void;
  readoutPanel: ReactNode;
  searchPanel: ReactNode;
};

/** The right edge rail: READOUT and (below it, alphabetical) SEARCH tabs. */
export function RightRail({
  activeSurface,
  onToggleSurface,
  readoutPanel,
  searchPanel,
}: RightRailProps) {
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
      <Shelf
        label="SEARCH"
        mnemonicIndex={0}
        edge="right"
        isOpen={activeSurface === "search"}
        onToggle={() => onToggleSurface("search")}
        panelId="search-drawer"
        panelLabel="Global slide search"
      >
        {searchPanel}
      </Shelf>
    </nav>
  );
}
