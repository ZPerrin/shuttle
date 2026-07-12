import { useState } from "react";
import "./clockwork.css";
import { PlateCaption } from "./PlateCaption";
import { TAU } from "./gears";
import {
  beatCount,
  beatsPerMinute,
  escapeWheelAngle,
  pendulumAngle,
  pendulumPeriod,
  tickIntensity,
} from "./escapement";
import { stopClockworkGesture } from "./interaction";
import { useIntegratedValue, usePrefersReducedMotion } from "./motionHooks";

const PIVOT = { x: 480, y: 128 };
const WHEEL = { x: 480, y: 262 };
const WHEEL_TEETH = 30;
const WHEEL_ROOT = 62;
const WHEEL_TIP = 80;
const SWING_AMPLITUDE = 0.18; // display amplitude, radians
const ANCHOR_RADIUS = 84;
const ANCHOR_HALF_ANGLE = 35; // degrees off vertical

const sawWheelPath = (teeth: number, rootRadius: number, tipRadius: number): string => {
  const pitch = TAU / teeth;
  const parts: string[] = [];
  for (let k = 0; k < teeth; k += 1) {
    const rootAngle = k * pitch;
    const tipAngle = rootAngle + pitch * 0.62;
    parts.push(
      `${k === 0 ? "M" : "L"} ${(rootRadius * Math.cos(rootAngle)).toFixed(2)} ${(rootRadius * Math.sin(rootAngle)).toFixed(2)}`,
      `L ${(tipRadius * Math.cos(tipAngle)).toFixed(2)} ${(tipRadius * Math.sin(tipAngle)).toFixed(2)}`,
    );
  }
  return `${parts.join(" ")} Z`;
};

const WHEEL_PATH = sawWheelPath(WHEEL_TEETH, WHEEL_ROOT, WHEEL_TIP);

const palletEnd = (side: -1 | 1) => {
  const angle = ((90 + side * ANCHOR_HALF_ANGLE) * Math.PI) / 180;
  return { x: PIVOT.x + ANCHOR_RADIUS * Math.cos(angle), y: PIVOT.y + ANCHOR_RADIUS * Math.sin(angle) };
};
const PALLET_LEFT = palletEnd(1);
const PALLET_RIGHT = palletEnd(-1);
const APEX = { x: PIVOT.x, y: PIVOT.y + 42 };

const hookTo = (from: { x: number; y: number }) => {
  const dx = WHEEL.x - from.x;
  const dy = WHEEL.y - from.y;
  const length = Math.hypot(dx, dy);
  return { x: from.x + (dx / length) * 15, y: from.y + (dy / length) * 15 };
};
const HOOK_LEFT = hookTo(PALLET_LEFT);
const HOOK_RIGHT = hookTo(PALLET_RIGHT);

/**
 * Plate 04 — the escapement. The pendulum keeps T = 2π√(L/g); each swing
 * releases the wheel by half a tooth, so two beats advance it one tooth.
 */
export function EscapementPlate() {
  const reduced = usePrefersReducedMotion();
  const [length, setLength] = useState(0.99);
  const [manualPhase, setManualPhase] = useState(0);

  const period = pendulumPeriod(length);
  const autoPhase = useIntegratedValue(!reduced, TAU / period);
  const phase = autoPhase + manualPhase;
  const time = (phase / TAU) * period;

  const swing = pendulumAngle(time, period, SWING_AMPLITUDE);
  const wheelDegrees = (escapeWheelAngle(time, period, WHEEL_TEETH) * 180) / Math.PI;
  const beats = beatCount(time, period);
  const pulse = tickIntensity(time, period);
  const bpm = beatsPerMinute(length);

  const rodLength = 80 + length * 130;
  const swingDegrees = (swing * 180) / Math.PI;
  const anchorDegrees = swingDegrees * 0.55;
  const bobY = PIVOT.y + rodLength;
  const activePallet = beats % 2 === 0 ? PALLET_RIGHT : PALLET_LEFT;

  const dimX = 318;

  return (
    <div className="clockwork-plate" data-reduced-motion={reduced ? "true" : "false"}>
      <svg
        className="clockwork-figure"
        viewBox="0 0 960 540"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="A pendulum and escape wheel releasing one tooth per swing"
      >
        {/* ceiling support */}
        <g stroke="var(--cw-ink-soft)" strokeWidth="1" fill="none">
          <line x1={PIVOT.x - 44} y1={PIVOT.y - 24} x2={PIVOT.x + 44} y2={PIVOT.y - 24} />
          {[-36, -24, -12, 0, 12, 24, 36].map((dx) => (
            <line
              key={dx}
              x1={PIVOT.x + dx}
              y1={PIVOT.y - 24}
              x2={PIVOT.x + dx - 8}
              y2={PIVOT.y - 34}
            />
          ))}
        </g>
        <path
          d={`M ${PIVOT.x} ${PIVOT.y} L ${PIVOT.x - 14} ${PIVOT.y - 24} L ${PIVOT.x + 14} ${PIVOT.y - 24} Z`}
          fill="var(--cw-paper-high)"
          stroke="var(--cw-ink)"
          strokeWidth="1.2"
        />

        {/* escape wheel */}
        <g transform={`translate(${WHEEL.x} ${WHEEL.y})`}>
          <circle r={WHEEL_TIP} fill="none" stroke="var(--cw-accent-soft)" strokeWidth="1" strokeDasharray="3 6" />
          <g transform={`rotate(${wheelDegrees})`}>
            <path d={WHEEL_PATH} fill="var(--cw-paper-high)" stroke="var(--cw-ink)" strokeWidth="1.3" strokeLinejoin="round" />
            <circle r={WHEEL_ROOT * 0.55} fill="none" stroke="var(--cw-ink)" strokeWidth="1" />
            {[0, 1, 2, 3].map((spoke) => {
              const a = (spoke * Math.PI) / 2 + Math.PI / 4;
              return (
                <line
                  key={spoke}
                  x1={Math.cos(a) * 8}
                  y1={Math.sin(a) * 8}
                  x2={Math.cos(a) * WHEEL_ROOT * 0.55}
                  y2={Math.sin(a) * WHEEL_ROOT * 0.55}
                  stroke="var(--cw-ink)"
                  strokeWidth="1"
                />
              );
            })}
            <circle r={8} fill="var(--cw-paper-high)" stroke="var(--cw-ink)" strokeWidth="1.2" />
          </g>
        </g>

        {/* anchor, rocking with the pendulum */}
        <g transform={`rotate(${anchorDegrees} ${PIVOT.x} ${PIVOT.y})`}>
          <path
            d={`M ${PIVOT.x} ${PIVOT.y} L ${APEX.x} ${APEX.y} M ${PALLET_LEFT.x} ${PALLET_LEFT.y} L ${APEX.x} ${APEX.y} L ${PALLET_RIGHT.x} ${PALLET_RIGHT.y}`}
            fill="none"
            stroke="var(--cw-ink)"
            strokeWidth="2.4"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <path
            d={`M ${PALLET_LEFT.x} ${PALLET_LEFT.y} L ${HOOK_LEFT.x} ${HOOK_LEFT.y} M ${PALLET_RIGHT.x} ${PALLET_RIGHT.y} L ${HOOK_RIGHT.x} ${HOOK_RIGHT.y}`}
            fill="none"
            stroke="var(--cw-accent)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </g>

        {/* tick pulse at the working pallet */}
        {pulse > 0 ? (
          <g>
            <circle
              cx={activePallet.x}
              cy={activePallet.y}
              r={6 + 12 * (1 - pulse)}
              fill="none"
              stroke="var(--cw-accent)"
              strokeWidth="1.4"
              opacity={0.75 * pulse}
            />
            <text
              x={activePallet.x + (activePallet === PALLET_RIGHT ? 26 : -26)}
              y={activePallet.y - 10}
              textAnchor={activePallet === PALLET_RIGHT ? "start" : "end"}
              fontSize="11"
              letterSpacing="0.2em"
              fill="var(--cw-accent)"
              opacity={pulse}
            >
              {beats % 2 === 0 ? "tock" : "tick"}
            </text>
          </g>
        ) : null}

        {/* pendulum */}
        <g transform={`rotate(${swingDegrees} ${PIVOT.x} ${PIVOT.y})`}>
          <line x1={PIVOT.x} y1={PIVOT.y} x2={PIVOT.x} y2={bobY} stroke="var(--cw-ink)" strokeWidth="2.2" />
          <circle cx={PIVOT.x} cy={bobY} r={20} fill="var(--cw-paper-high)" stroke="var(--cw-ink)" strokeWidth="1.6" />
          <circle cx={PIVOT.x} cy={bobY} r={4} fill="var(--cw-accent)" />
        </g>
        <circle cx={PIVOT.x} cy={PIVOT.y} r={4} fill="var(--cw-ink)" />

        {/* dimension: pendulum length */}
        <g stroke="var(--cw-ink-soft)" strokeWidth="1">
          <line x1={PIVOT.x - 24} y1={PIVOT.y} x2={dimX} y2={PIVOT.y} strokeDasharray="1 4" />
          <line x1={PIVOT.x - 44} y1={bobY} x2={dimX} y2={bobY} strokeDasharray="1 4" />
          <line x1={dimX} y1={PIVOT.y} x2={dimX} y2={bobY} />
          <line x1={dimX - 4} y1={PIVOT.y + 4} x2={dimX + 4} y2={PIVOT.y - 4} />
          <line x1={dimX - 4} y1={bobY + 4} x2={dimX + 4} y2={bobY - 4} />
        </g>
        <text
          x={dimX - 8}
          y={(PIVOT.y + bobY) / 2}
          textAnchor="middle"
          fontSize="11"
          letterSpacing="0.12em"
          fill="var(--cw-ink-soft)"
          transform={`rotate(-90 ${dimX - 8} ${(PIVOT.y + bobY) / 2})`}
        >
          L = {length.toFixed(2)} m
        </text>
      </svg>

      <PlateCaption
        plateNo="Plate 04/05"
        title="The escapement"
        note="each swing releases one tooth — this is where time comes from"
      />

      <div className="clockwork-readout">
        <span>T = 2π·√(L/g) = {period.toFixed(2)} s</span>
        <span className="clockwork-figure-value clockwork-accent">{bpm.toFixed(1)} beats/min</span>
        <span className="clockwork-note">
          {beats} beats · wheel {WHEEL_TEETH} teeth · ½ tooth per beat
        </span>
      </div>

      <div className="clockwork-controls">
        <label>
          pendulum L
          <input
            type="range"
            min={0.25}
            max={2}
            step={0.01}
            value={length}
            onPointerDown={stopClockworkGesture}
            onClick={stopClockworkGesture}
            onChange={(event) => setLength(Number(event.target.value))}
          />
          <span className="clockwork-value">{length.toFixed(2)} m</span>
        </label>
        <button
          type="button"
          className="clockwork-primary"
          onPointerDown={stopClockworkGesture}
          onClick={(event) => {
            event.stopPropagation();
            setManualPhase((current) => current + Math.PI);
          }}
        >
          advance one beat
        </button>
        <span className="clockwork-note">
          {reduced ? "reduced motion — beat by hand · " : ""}longer pendulum, slower time
        </span>
      </div>
    </div>
  );
}
