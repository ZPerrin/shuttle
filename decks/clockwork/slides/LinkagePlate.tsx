import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSlideLifecycle } from "../../../webapp/src/slides/slideLifecycle";
import "./clockwork.css";
import { PlateCaption } from "./PlateCaption";
import { TAU, normalizeAngle, type Vec2 } from "./gears";
import { stopClockworkGesture } from "./interaction";
import {
  classifyGrashof,
  crankArc,
  groundLength,
  solveFourBar,
  sweepCouplerCurve,
  type FourBar,
} from "./linkage";
import { useIntegratedValue, usePrefersReducedMotion } from "./motionHooks";
import { polylinePath } from "./svg";

const ELBOW = -1 as const;
const PEN_OFFSET = { along: 0.6, across: -85 };
const SWEEP_SAMPLES = 360;
const TRAIL_SAMPLES = 100;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * Plate 03 — a four-bar linkage tracing its coupler curve. The position
 * problem is solved exactly (circle–circle intersection); Grashof's condition
 * decides whether the crank spins or the whole thing rocks between toggles.
 */
export function LinkagePlate() {
  const lifecycle = useSlideLifecycle();
  const reduced = usePrefersReducedMotion();
  const [groundA, setGroundA] = useState<Vec2>({ x: 310, y: 335 });
  const [groundD, setGroundD] = useState<Vec2>({ x: 650, y: 335 });
  const [crank, setCrank] = useState(70);
  const [coupler, setCoupler] = useState(260);
  const [rocker, setRocker] = useState(180);
  const [manualDeg, setManualDeg] = useState(35);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<"a" | "d" | null>(null);
  const dragTargetRef = useRef<SVGGElement | null>(null);
  const dragPointerIdRef = useRef<number | null>(null);

  const clearDrag = useCallback(() => {
    const target = dragTargetRef.current;
    const pointerId = dragPointerIdRef.current;
    if (target && pointerId !== null) {
      try {
        if (!target.hasPointerCapture || target.hasPointerCapture(pointerId)) {
          target.releasePointerCapture(pointerId);
        }
      } catch {
        // Pointer capture may already be gone when a host changes ownership.
      }
    }
    dragRef.current = null;
    dragTargetRef.current = null;
    dragPointerIdRef.current = null;
  }, []);

  useEffect(() => {
    if (!lifecycle.isActive) {
      clearDrag();
    }
    return clearDrag;
  }, [clearDrag, lifecycle.isActive]);

  const fourBar: FourBar = useMemo(
    () => ({ groundA, groundD, crank, coupler, rocker }),
    [groundA, groundD, crank, coupler, rocker],
  );
  const ground = groundLength(fourBar);
  const grashof = classifyGrashof({ crank, coupler, rocker, ground });
  const arc = useMemo(() => crankArc(fourBar), [fourBar]);
  const sweep = useMemo(
    () => sweepCouplerCurve(fourBar, ELBOW, PEN_OFFSET, SWEEP_SAMPLES),
    [fourBar],
  );

  const phase = useIntegratedValue(!reduced && arc.span > 0, arc.full ? 0.9 : 1.5);
  const theta = reduced
    ? arc.full
      ? (manualDeg * TAU) / 360
      : arc.start + (arc.span * manualDeg) / 360
    : arc.full
      ? phase
      : arc.start + arc.span * (0.5 - 0.5 * Math.cos(phase));
  const pose = arc.span > 0 ? solveFourBar(fourBar, theta, ELBOW, PEN_OFFSET) : null;

  // The full coupler curve persists faintly; a brighter trail follows the pen.
  const curveSegments = useMemo(() => {
    const segments: Vec2[][] = [];
    let current: Vec2[] = [];
    for (const sample of sweep) {
      if (sample.pose) {
        current.push(sample.pose.pen);
      } else if (current.length > 0) {
        segments.push(current);
        current = [];
      }
    }
    if (current.length > 0) {
      segments.push(current);
    }
    return segments;
  }, [sweep]);

  const fraction = arc.full
    ? normalizeAngle(theta) / TAU
    : arc.span > 0
      ? clamp((theta - arc.start) / arc.span, 0, 1)
      : 0;
  const headIndex = Math.round(fraction * SWEEP_SAMPLES);
  const trail: Vec2[] = [];
  for (let back = TRAIL_SAMPLES; back >= 0; back -= 1) {
    let index = headIndex - back;
    if (arc.full) {
      index = ((index % SWEEP_SAMPLES) + SWEEP_SAMPLES) % SWEEP_SAMPLES;
    } else if (index < 0) {
      continue;
    }
    const sample = sweep[index];
    if (sample?.pose) {
      trail.push(sample.pose.pen);
    }
  }
  const trailSplit = Math.floor(trail.length / 2);

  const toSvg = (event: React.PointerEvent): Vec2 | null => {
    const svg = svgRef.current;
    if (!svg) {
      return null;
    }
    const ctm = svg.getScreenCTM();
    if (!ctm) {
      return null;
    }
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const local = point.matrixTransform(ctm.inverse());
    return { x: local.x, y: local.y };
  };

  const beginDrag = (which: "a" | "d") => (event: React.PointerEvent<SVGGElement>) => {
    if (!lifecycle.isActive) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    dragRef.current = which;
    dragTargetRef.current = event.currentTarget;
    dragPointerIdRef.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveDrag = (event: React.PointerEvent<SVGGElement>) => {
    if (!lifecycle.isActive || !dragRef.current) {
      return;
    }
    event.stopPropagation();
    const point = toSvg(event);
    if (!point) {
      return;
    }
    const next = { x: clamp(point.x, 130, 830), y: clamp(point.y, 140, 420) };
    if (dragRef.current === "a") {
      setGroundA(next);
    } else {
      setGroundD(next);
    }
  };
  const endDrag = (event: React.PointerEvent<SVGGElement>) => {
    if (dragRef.current) {
      event.stopPropagation();
      clearDrag();
    }
  };

  const pivotGlyph = (which: "a" | "d", at: Vec2, label: string) => (
    <g
      className="clockwork-pivot"
      onPointerDown={beginDrag(which)}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onClick={stopClockworkGesture}
    >
      {/* fixed-support hatching */}
      <path
        d={`M ${at.x - 14} ${at.y + 14} L ${at.x + 14} ${at.y + 14} M ${at.x - 10} ${at.y + 21} L ${at.x - 3} ${at.y + 14} M ${at.x - 1} ${at.y + 21} L ${at.x + 6} ${at.y + 14} M ${at.x + 8} ${at.y + 21} L ${at.x + 14} ${at.y + 15}`}
        stroke="var(--cw-ink-soft)"
        strokeWidth="1"
        fill="none"
      />
      <circle cx={at.x} cy={at.y} r={12} fill="var(--cw-paper-high)" stroke="var(--cw-ink)" strokeWidth="1.5" />
      <circle cx={at.x} cy={at.y} r={3} fill="var(--cw-ink)" />
      <text
        x={at.x}
        y={at.y + 38}
        textAnchor="middle"
        fontSize="10"
        letterSpacing="0.14em"
        fill="var(--cw-ink-soft)"
      >
        {label}
      </text>
    </g>
  );

  return (
    <div className="clockwork-plate" data-reduced-motion={reduced ? "true" : "false"}>
      <svg
        ref={svgRef}
        className="clockwork-figure"
        viewBox="0 0 960 540"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="A four-bar linkage tracing its coupler curve"
      >
        {/* ground link */}
        <line
          x1={groundA.x}
          y1={groundA.y}
          x2={groundD.x}
          y2={groundD.y}
          stroke="var(--cw-hairline)"
          strokeWidth="1.2"
          strokeDasharray="5 5"
        />

        {/* persistent coupler curve */}
        {curveSegments.map((segment, index) => (
          <path
            key={index}
            d={polylinePath(segment)}
            fill="none"
            stroke="var(--cw-accent)"
            strokeOpacity="0.22"
            strokeWidth="1.2"
          />
        ))}

        {/* fading trail behind the pen */}
        {trail.length > 2 ? (
          <>
            <path
              d={polylinePath(trail.slice(0, trailSplit + 1))}
              fill="none"
              stroke="var(--cw-accent)"
              strokeOpacity="0.35"
              strokeWidth="1.6"
            />
            <path
              d={polylinePath(trail.slice(trailSplit))}
              fill="none"
              stroke="var(--cw-accent)"
              strokeOpacity="0.85"
              strokeWidth="1.8"
            />
          </>
        ) : null}

        {pose ? (
          <g>
            {/* coupler plate with the pen point */}
            <polygon
              points={`${pose.b.x},${pose.b.y} ${pose.c.x},${pose.c.y} ${pose.pen.x},${pose.pen.y}`}
              fill="var(--cw-accent-faint)"
              stroke="var(--cw-hairline)"
              strokeWidth="1"
            />
            <line x1={groundA.x} y1={groundA.y} x2={pose.b.x} y2={pose.b.y} stroke="var(--cw-accent)" strokeWidth="3.5" strokeLinecap="round" />
            <line x1={pose.b.x} y1={pose.b.y} x2={pose.c.x} y2={pose.c.y} stroke="var(--cw-ink)" strokeWidth="3" strokeLinecap="round" />
            <line x1={pose.c.x} y1={pose.c.y} x2={groundD.x} y2={groundD.y} stroke="var(--cw-ink)" strokeWidth="3" strokeLinecap="round" />
            <circle cx={pose.b.x} cy={pose.b.y} r={5} fill="var(--cw-paper-high)" stroke="var(--cw-ink)" strokeWidth="1.4" />
            <circle cx={pose.c.x} cy={pose.c.y} r={5} fill="var(--cw-paper-high)" stroke="var(--cw-ink)" strokeWidth="1.4" />
            <circle cx={pose.pen.x} cy={pose.pen.y} r={4.5} fill="var(--cw-accent)" />
            <circle cx={pose.pen.x} cy={pose.pen.y} r={9} fill="none" stroke="var(--cw-accent)" strokeOpacity="0.4" strokeWidth="1" />
          </g>
        ) : (
          <text x={480} y={230} textAnchor="middle" fontSize="12" letterSpacing="0.14em" fill="var(--cw-accent)">
            links cannot close — shorten the ground or lengthen the coupler
          </text>
        )}

        {pivotGlyph("a", groundA, "ground a — drag")}
        {pivotGlyph("d", groundD, "ground d — drag")}
      </svg>

      <PlateCaption
        plateNo="Plate 03/05"
        title="The four-bar linkage"
        note="the coupler point traces a curve"
      />

      <div className="clockwork-readout">
        <span>
          a={crank} b={coupler} c={rocker} g={Math.round(ground)}
        </span>
        <span>
          s+l = {Math.round(grashof.shortestPlusLongest)} {grashof.grashof ? "≤" : ">"} p+q ={" "}
          {Math.round(grashof.otherTwo)}
        </span>
        <span className={`clockwork-figure-value${grashof.grashof ? " clockwork-accent" : ""}`}>
          {grashof.grashof ? "grashof" : "non-grashof"} · {grashof.type}
        </span>
        <span className="clockwork-note">
          {arc.span === 0
            ? "no assembly — the loop cannot close"
            : arc.full
              ? "the crank turns through a full circle"
              : "the crank rocks between its toggle points"}
        </span>
      </div>

      <div className="clockwork-controls">
        <label>
          crank a
          <input
            type="range"
            min={30}
            max={160}
            step={1}
            value={crank}
            onPointerDown={stopClockworkGesture}
            onClick={stopClockworkGesture}
            onChange={(event) => setCrank(Number(event.target.value))}
          />
          <span className="clockwork-value">{crank}</span>
        </label>
        <label>
          coupler b
          <input
            type="range"
            min={80}
            max={320}
            step={1}
            value={coupler}
            onPointerDown={stopClockworkGesture}
            onClick={stopClockworkGesture}
            onChange={(event) => setCoupler(Number(event.target.value))}
          />
          <span className="clockwork-value">{coupler}</span>
        </label>
        <label>
          rocker c
          <input
            type="range"
            min={60}
            max={300}
            step={1}
            value={rocker}
            onPointerDown={stopClockworkGesture}
            onClick={stopClockworkGesture}
            onChange={(event) => setRocker(Number(event.target.value))}
          />
          <span className="clockwork-value">{rocker}</span>
        </label>
        {reduced ? (
          <label>
            crank angle
            <input
              type="range"
              min={0}
              max={360}
              step={1}
              value={manualDeg}
              onPointerDown={stopClockworkGesture}
              onClick={stopClockworkGesture}
              onChange={(event) => setManualDeg(Number(event.target.value))}
            />
            <span className="clockwork-value">{manualDeg}°</span>
          </label>
        ) : null}
        <span className="clockwork-note">drag the ground pivots</span>
      </div>
    </div>
  );
}
