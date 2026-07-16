import { useMemo, useState } from "react";
import "./clockwork.css";
import { GearGlyph } from "./GearGlyph";
import { PlateCaption } from "./PlateCaption";
import { TAU, pitchRadius, solveTrain } from "./gears";
import { stopClockworkGesture } from "./interaction";
import { useIntegratedValue, usePrefersReducedMotion } from "./motionHooks";

const TEETH_MIN = 8;
const TEETH_MAX = 48;
const SUBSCRIPTS = ["₁", "₂", "₃"];
const CENTRE_Y = 232;

/** Curved rotation-sense arrow above a wheel. */
function RotationArrow({ cx, cy, r, clockwise }: { cx: number; cy: number; r: number; clockwise: boolean }) {
  const a0 = (-128 * Math.PI) / 180;
  const a1 = (-52 * Math.PI) / 180;
  const start = clockwise ? a0 : a1;
  const end = clockwise ? a1 : a0;
  const sx = cx + r * Math.cos(start);
  const sy = cy + r * Math.sin(start);
  const ex = cx + r * Math.cos(end);
  const ey = cy + r * Math.sin(end);
  const tangent = end + (clockwise ? Math.PI / 2 : -Math.PI / 2);
  const barb = (angle: number) =>
    `${(ex + 9 * Math.cos(angle)).toFixed(1)} ${(ey + 9 * Math.sin(angle)).toFixed(1)}`;
  return (
    <g stroke="var(--cw-accent)" fill="none" strokeWidth="1.4">
      <path d={`M ${sx.toFixed(1)} ${sy.toFixed(1)} A ${r} ${r} 0 0 ${clockwise ? 1 : 0} ${ex.toFixed(1)} ${ey.toFixed(1)}`} />
      <path d={`M ${barb(tangent + Math.PI - 0.5)} L ${ex.toFixed(1)} ${ey.toFixed(1)} L ${barb(tangent + Math.PI + 0.5)}`} />
    </g>
  );
}

/**
 * Plate 02 — the wheel train playground. Tooth counts re-derive the geometry
 * live; rotation follows ω ∝ 1/N with alternating sign, so the idler's size
 * cancels out of the ratio and only flips direction.
 */
export function TrainPlate() {
  const reduced = usePrefersReducedMotion();
  const [teeth, setTeeth] = useState<[number, number, number]>([12, 32, 20]);
  const [rpm, setRpm] = useState(10);
  const [manualAngle, setManualAngle] = useState(0);

  const autoAngle = useIntegratedValue(!reduced, (rpm * TAU) / 60);
  const crankAngle = autoAngle + manualAngle;

  const toothSum = teeth[0] + teeth[1] + teeth[2];
  const module = Math.min(11, 620 / toothSum);
  const startX = (960 - module * toothSum) / 2 + pitchRadius(teeth[0], module);

  const train = useMemo(
    () => solveTrain([...teeth], module, { x: startX, y: CENTRE_Y, angle: 0, omega: 1 }),
    [teeth, module, startX],
  );

  const ratio = teeth[0] / teeth[2];
  const outputRpm = rpm * ratio;

  const stepTooth = (index: 0 | 1 | 2, delta: number) => {
    setTeeth((current) => {
      const next: [number, number, number] = [...current];
      next[index] = Math.min(TEETH_MAX, Math.max(TEETH_MIN, current[index] + delta));
      return next;
    });
  };

  return (
    <div className="clockwork-plate" data-reduced-motion={reduced ? "true" : "false"}>
      <svg
        className="clockwork-figure"
        viewBox="0 0 960 540"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="A three-gear train with adjustable tooth counts"
      >
        {/* datum line through the centres */}
        <line
          x1={train[0].x - train[0].radius - 40}
          y1={CENTRE_Y}
          x2={train[2].x + train[2].radius + 40}
          y2={CENTRE_Y}
          stroke="var(--cw-hairline)"
          strokeWidth="1"
          strokeDasharray="2 5"
        />

        {train.map((gear, index) => {
          const tipRadius = gear.radius + module * 0.85;
          return (
            <g key={index}>
              <GearGlyph
                teeth={gear.teeth}
                module={module}
                x={gear.x}
                y={gear.y}
                angle={gear.angle + gear.omega * crankAngle}
              />
              <RotationArrow cx={gear.x} cy={gear.y} r={tipRadius + 18} clockwise={gear.omega > 0} />
              <text
                x={gear.x}
                y={gear.y + tipRadius + 30}
                textAnchor="middle"
                fontSize="11"
                letterSpacing="0.12em"
                fill="var(--cw-ink-soft)"
              >
                N{SUBSCRIPTS[index]} = {gear.teeth} · ω = {gear.omega > 0 ? "+" : "−"}
                {Math.abs(gear.omega * rpm).toFixed(1)} rpm
              </text>
            </g>
          );
        })}
      </svg>

      <PlateCaption
        plateNo="Plate 02/05"
        title="The wheel train"
        note="ω ∝ 1/N · meshed wheels counter-rotate"
      />

      <div className="clockwork-readout">
        <span>
          ω₃/ω₁ = (−N₁/N₂)(−N₂/N₃) = +N₁/N₃ = +{teeth[0]}/{teeth[2]}
        </span>
        <span className="clockwork-figure-value clockwork-accent">
          {outputRpm.toFixed(1)} rpm out
        </span>
        <span className="clockwork-note">the idler N₂ cancels — it only flips direction twice</span>
      </div>

      <div className="clockwork-controls">
        {([0, 1, 2] as const).map((index) => (
          <span className="clockwork-stepper" key={index}>
            <span>N{SUBSCRIPTS[index]}</span>
            <button
              type="button"
              aria-label={`Fewer teeth on wheel ${index + 1}`}
              onPointerDown={stopClockworkGesture}
              onClick={(event) => {
                event.stopPropagation();
                stepTooth(index, -2);
              }}
            >
              −
            </button>
            <output>{teeth[index]}</output>
            <button
              type="button"
              aria-label={`More teeth on wheel ${index + 1}`}
              onPointerDown={stopClockworkGesture}
              onClick={(event) => {
                event.stopPropagation();
                stepTooth(index, 2);
              }}
            >
              +
            </button>
          </span>
        ))}
        <label>
          crank
          <input
            type="range"
            min={2}
            max={30}
            step={1}
            value={rpm}
            onPointerDown={stopClockworkGesture}
            onClick={stopClockworkGesture}
            onChange={(event) => setRpm(Number(event.target.value))}
          />
          <span className="clockwork-value">{rpm} rpm</span>
        </label>
        <button
          type="button"
          className="clockwork-primary"
          onPointerDown={stopClockworkGesture}
          onClick={(event) => {
            event.stopPropagation();
            setManualAngle((angle) => angle + Math.PI / 6);
          }}
        >
          hand-crank +30°
        </button>
        {reduced ? <span className="clockwork-note">reduced motion — crank by hand</span> : null}
      </div>
    </div>
  );
}
