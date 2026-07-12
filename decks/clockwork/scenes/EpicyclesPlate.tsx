import { useMemo, useState } from "react";
import "./clockwork.css";
import { PlateCaption } from "./PlateCaption";
import { gearOutlinePoints, type Vec2 } from "./gears";
import {
  chainPositions,
  dft,
  reconstructPoint,
  reconstructionError,
  sortByAmplitude,
} from "./epicycles";
import { stopClockworkGesture } from "./interaction";
import { useIntegratedValue, usePrefersReducedMotion } from "./motionHooks";
import { polylinePath } from "./svg";

const CENTRE = { x: 600, y: 258 };
const TARGET_SAMPLES = 180;
const CURVE_SAMPLES = 320;
const TRAIL_SAMPLES = 135;
const MAX_TERMS = 30;

const verdictFor = (count: number): string => {
  if (count <= 1) return "one circle — a wobble";
  if (count < 6) return "a rumour of a machine";
  if (count < 16) return "recognisably a gear";
  return "the drawing itself";
};

/**
 * Plate 05 — the closer. A genuine discrete Fourier series of a gear
 * silhouette: each term is one rotating circle, chained tip-to-tip; with all
 * of them the tip lands back on every target point exactly.
 */
export function EpicyclesPlate() {
  const reduced = usePrefersReducedMotion();
  const [count, setCount] = useState(8);

  const target = useMemo(() => gearOutlinePoints(8, 16, TARGET_SAMPLES), []);
  const terms = useMemo(() => sortByAmplitude(dft(target)), [target]);
  const active = useMemo(() => terms.slice(0, count), [terms, count]);
  const error = useMemo(() => reconstructionError(active, target), [active, target]);

  const curve = useMemo(() => {
    const points: Vec2[] = [];
    for (let i = 0; i <= CURVE_SAMPLES; i += 1) {
      points.push(reconstructPoint(active, i / CURVE_SAMPLES));
    }
    return points;
  }, [active]);

  const cycles = useIntegratedValue(!reduced, 0.055);
  const t = (cycles + 0.13) % 1;
  const chain = chainPositions(active, t);
  const tip = chain[chain.length - 1];

  const headIndex = Math.floor(t * CURVE_SAMPLES);
  const trail: Vec2[] = [];
  if (!reduced) {
    for (let back = TRAIL_SAMPLES; back >= 0; back -= 1) {
      const index = (((headIndex - back) % CURVE_SAMPLES) + CURVE_SAMPLES) % CURVE_SAMPLES;
      trail.push(curve[index]);
    }
  }
  const trailSplit = Math.floor(trail.length / 2);

  return (
    <div className="clockwork-plate" data-reduced-motion={reduced ? "true" : "false"}>
      <svg
        className="clockwork-figure"
        viewBox="0 0 960 540"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="A chain of Fourier epicycles drawing a gear outline"
      >
        <g transform={`translate(${CENTRE.x} ${CENTRE.y})`}>
          {/* the target figure, as surveyed points */}
          {target
            .filter((_, index) => index % 5 === 0)
            .map((point, index) => (
              <circle key={index} cx={point.x} cy={point.y} r={1.4} fill="var(--cw-ink-soft)" opacity={0.55} />
            ))}

          {/* the partial-sum curve for the current term count */}
          <path
            d={polylinePath(curve)}
            fill="none"
            stroke="var(--cw-accent)"
            strokeOpacity={reduced ? 0.8 : 0.24}
            strokeWidth="1.3"
          />

          {/* fading trail behind the drawing tip */}
          {trail.length > 2 ? (
            <>
              <path
                d={polylinePath(trail.slice(0, trailSplit + 1))}
                fill="none"
                stroke="var(--cw-accent)"
                strokeOpacity="0.4"
                strokeWidth="1.6"
              />
              <path
                d={polylinePath(trail.slice(trailSplit))}
                fill="none"
                stroke="var(--cw-accent)"
                strokeOpacity="0.9"
                strokeWidth="1.8"
              />
            </>
          ) : null}

          {/* the epicycle chain */}
          {active.map((term, index) =>
            term.amp < 0.4 ? null : (
              <circle
                key={index}
                cx={chain[index].x}
                cy={chain[index].y}
                r={term.amp}
                fill="none"
                stroke="var(--cw-hairline)"
                strokeWidth="0.8"
              />
            ),
          )}
          {active.map((_, index) => (
            <line
              key={index}
              x1={chain[index].x}
              y1={chain[index].y}
              x2={chain[index + 1].x}
              y2={chain[index + 1].y}
              stroke="var(--cw-ink)"
              strokeWidth="1"
            />
          ))}
          {chain.slice(0, -1).map((joint, index) => (
            <circle key={index} cx={joint.x} cy={joint.y} r={1.3} fill="var(--cw-ink)" />
          ))}
          <circle cx={tip.x} cy={tip.y} r={4} fill="var(--cw-accent)" />
          <circle cx={tip.x} cy={tip.y} r={8.5} fill="none" stroke="var(--cw-accent)" strokeOpacity="0.4" strokeWidth="1" />
        </g>
      </svg>

      <PlateCaption
        plateNo="Plate 05/05"
        title="Fourier epicycles"
        note="enough circles can draw anything"
      />

      <div className="clockwork-readout">
        <span>
          f(t) = Σ cₖ·e^(i2πkt) · k sorted by |cₖ|
        </span>
        <span className="clockwork-figure-value clockwork-accent">
          {count} / {MAX_TERMS} circles
        </span>
        <span className="clockwork-note">rms error = {error.toFixed(2)} u · {verdictFor(count)}</span>
      </div>

      <div className="clockwork-controls">
        <label>
          circles
          <input
            type="range"
            min={1}
            max={MAX_TERMS}
            step={1}
            value={count}
            onPointerDown={stopClockworkGesture}
            onClick={stopClockworkGesture}
            onChange={(event) => setCount(Number(event.target.value))}
          />
          <span className="clockwork-value">{count}</span>
        </label>
        <span className="clockwork-note">
          {reduced
            ? "reduced motion — the finished curve is shown; the slider still redraws it"
            : "at 1 it wobbles · at 30 it draws the gear it came from"}
        </span>
      </div>
    </div>
  );
}
