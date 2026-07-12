import { useMemo } from "react";
import "./clockwork.css";
import { GearGlyph } from "./GearGlyph";
import { solveTrain } from "./gears";
import { useIntegratedValue, usePrefersReducedMotion } from "./motionHooks";

const DRIVE_TEETH = 24;
const DRIVEN_TEETH = 16;
const MODULE = 9;
/** Mesh direction in plate coordinates: down and slightly left. */
const MESH_DIRECTION = 1.95;

/**
 * Plate 01 — the frontispiece. A meshing pair turns continuously at the true
 * −N₁/N₂ ratio, phase-aligned mid-mesh; reduced motion leaves it posed there.
 */
export function TitlePlate() {
  const reduced = usePrefersReducedMotion();
  const crank = useIntegratedValue(!reduced, 0.3);

  const train = useMemo(
    () =>
      solveTrain(
        [DRIVE_TEETH, DRIVEN_TEETH],
        MODULE,
        { x: 668, y: 196, angle: 0.13, omega: 1 },
        [MESH_DIRECTION],
      ),
    [],
  );
  const drive = train[0];
  const driven = train[1];
  const centreDistance = drive.radius + driven.radius;

  // Dimension line offset perpendicular to the line of centres.
  const nx = Math.cos(MESH_DIRECTION + Math.PI / 2);
  const ny = Math.sin(MESH_DIRECTION + Math.PI / 2);
  const offset = -138;
  const d1 = { x: drive.x + nx * offset, y: drive.y + ny * offset };
  const d2 = { x: driven.x + nx * offset, y: driven.y + ny * offset };
  const mid = { x: (d1.x + d2.x) / 2, y: (d1.y + d2.y) / 2 };

  return (
    <div className="clockwork-plate" data-reduced-motion={reduced ? "true" : "false"}>
      <svg
        className="clockwork-figure"
        viewBox="0 0 960 540"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Two meshing gears turning at a true tooth-count ratio"
      >
        {/* line of centres */}
        <line
          x1={drive.x}
          y1={drive.y}
          x2={driven.x}
          y2={driven.y}
          stroke="var(--cw-hairline)"
          strokeWidth="1"
          strokeDasharray="2 5"
        />

        <GearGlyph
          teeth={DRIVE_TEETH}
          module={MODULE}
          x={drive.x}
          y={drive.y}
          angle={drive.angle + drive.omega * crank}
        />
        <GearGlyph
          teeth={DRIVEN_TEETH}
          module={MODULE}
          x={driven.x}
          y={driven.y}
          angle={driven.angle + driven.omega * crank}
        />

        {/* dimension: centre distance */}
        <g stroke="var(--cw-ink-soft)" strokeWidth="1">
          <line x1={drive.x} y1={drive.y} x2={d1.x} y2={d1.y} strokeDasharray="1 4" />
          <line x1={driven.x} y1={driven.y} x2={d2.x} y2={d2.y} strokeDasharray="1 4" />
          <line x1={d1.x} y1={d1.y} x2={d2.x} y2={d2.y} />
          <line x1={d1.x - 4} y1={d1.y - 4} x2={d1.x + 4} y2={d1.y + 4} />
          <line x1={d2.x - 4} y1={d2.y - 4} x2={d2.x + 4} y2={d2.y + 4} />
        </g>
        <text
          x={mid.x + 12}
          y={mid.y - 6}
          fontSize="11"
          letterSpacing="0.12em"
          fill="var(--cw-ink-soft)"
        >
          c = m(N₁+N₂)/2 = {centreDistance}
        </text>

        {/* ratio annotation under the driven wheel */}
        <text
          x={driven.x}
          y={driven.y + driven.radius + MODULE + 32}
          textAnchor="middle"
          fontSize="11"
          letterSpacing="0.12em"
          fill="var(--cw-accent)"
        >
          ω₂ = −(N₁/N₂)·ω₁ = −1.5·ω₁
        </text>
      </svg>

      <div className="clockwork-title-block">
        <span className="clockwork-plate-no">A manual in five plates</span>
        <h1>
          CLOCK
          <br />
          WORK
        </h1>
        <div className="clockwork-rule" aria-hidden="true" />
        <p className="clockwork-subtitle">machines drawn from math</p>
        <p className="clockwork-title-note">
          nothing here is an illustration — every wheel, bar, and beat is computed live and
          obeys its own equations
        </p>
      </div>

      <p className="clockwork-footnote">
        pl. 01 · frontispiece — a 24:16 mesh, counter-rotating, tooth into gap
      </p>
    </div>
  );
}
