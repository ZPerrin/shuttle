import { useMemo } from "react";
import { gearPath, pitchRadius } from "./gears";

type GearGlyphProps = {
  teeth: number;
  module: number;
  x: number;
  y: number;
  /** Rotation in radians. */
  angle: number;
  showPitchCircle?: boolean;
};

/**
 * One drawn wheel: trapezoid teeth on a true pitch circle (dashed, in the
 * accent ink, as a drafting datum), four spokes so rotation reads, and a
 * fixed centre cross.
 */
export function GearGlyph({ teeth, module, x, y, angle, showPitchCircle = true }: GearGlyphProps) {
  const path = useMemo(() => gearPath(teeth, module), [teeth, module]);
  const radius = pitchRadius(teeth, module);
  const rootRadius = radius - module * 1.1;
  const hubRadius = Math.max(5, radius * 0.13);
  const ringRadius = Math.max(hubRadius + 3, rootRadius * 0.6);
  const degrees = (angle * 180) / Math.PI;

  return (
    <g transform={`translate(${x} ${y})`}>
      {showPitchCircle ? (
        <circle
          r={radius}
          fill="none"
          stroke="var(--cw-accent-soft)"
          strokeWidth="1"
          strokeDasharray="3 6"
        />
      ) : null}
      <g transform={`rotate(${degrees})`}>
        <path
          d={path}
          fill="var(--cw-paper-high)"
          stroke="var(--cw-ink)"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <circle r={ringRadius} fill="none" stroke="var(--cw-ink)" strokeWidth="1" />
        {[0, 1, 2, 3].map((spoke) => {
          const a = (spoke * Math.PI) / 2 + Math.PI / 4;
          return (
            <line
              key={spoke}
              x1={Math.cos(a) * hubRadius}
              y1={Math.sin(a) * hubRadius}
              x2={Math.cos(a) * ringRadius}
              y2={Math.sin(a) * ringRadius}
              stroke="var(--cw-ink)"
              strokeWidth="1"
            />
          );
        })}
        <circle r={hubRadius} fill="var(--cw-paper-high)" stroke="var(--cw-ink)" strokeWidth="1.2" />
      </g>
      <path
        d={`M ${-hubRadius * 0.55} 0 H ${hubRadius * 0.55} M 0 ${-hubRadius * 0.55} V ${hubRadius * 0.55}`}
        stroke="var(--cw-ink)"
        strokeWidth="0.8"
      />
    </g>
  );
}
