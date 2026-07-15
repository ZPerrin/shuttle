import { useMemo, useState, type ChangeEvent } from "react";
import { stopSpectraGesture } from "./interaction";
import { buildRosette, ROSETTE_RADIUS } from "./rosette";
import { formatSeed, freshSeed } from "./rng";
import "./spectra.css";

const INK: Record<"ink" | "accent" | "gold", string> = {
  ink: "#23425f",
  accent: "#a33b2e",
  gold: "#8a6a2f",
};

const DEFAULT_SEED = 0x5eedc0de;

/**
 * SPECTRA 03 — generative SVG guilloché. Hundreds of near-transparent
 * strokes from a deterministic engraving engine; the same plate number
 * always reprints the same plate. Shuffle mints a new seed; the wheel and
 * depth sliders re-derive the whole engraving live. The plate spins almost
 * imperceptibly, and not at all under reduced motion.
 */
export function RosetteSlide() {
  const [seed, setSeed] = useState(DEFAULT_SEED);
  const [ratio, setRatio] = useState(0.62);
  const [amplitude, setAmplitude] = useState(0.55);

  const strokes = useMemo(() => buildRosette(seed, { ratio, amplitude }), [seed, ratio, amplitude]);
  const viewBox = `${-ROSETTE_RADIUS} ${-ROSETTE_RADIUS} ${ROSETTE_RADIUS * 2} ${ROSETTE_RADIUS * 2}`;

  const handleRatio = (event: ChangeEvent<HTMLInputElement>) => setRatio(Number(event.target.value));
  const handleAmplitude = (event: ChangeEvent<HTMLInputElement>) =>
    setAmplitude(Number(event.target.value));

  return (
    <div className="spectra-slide spectra-rosette">
      <header className="sp-rosette-header">
        <span className="sp-rosette-kicker">Spectra 03 — generative svg</span>
        <strong>Guilloché</strong>
      </header>

      <div className="sp-rosette-stage">
        <div className="sp-rosette-plate">
          <svg className="sp-rosette-svg" viewBox={viewBox} role="img" aria-label="Guilloché rosette engraving">
            <g className="sp-rosette-spin">
              {strokes.map((stroke, index) => (
                <path
                  key={index}
                  d={stroke.d}
                  fill="none"
                  stroke={INK[stroke.color]}
                  strokeOpacity={stroke.opacity}
                  strokeWidth={stroke.width}
                />
              ))}
            </g>
          </svg>
          <span className="sp-rosette-plateno">plate nº {formatSeed(seed)}</span>
        </div>
      </div>

      <div className="sp-rosette-controls">
        <button
          type="button"
          className="sp-rosette-btn"
          onPointerDown={stopSpectraGesture}
          onClick={(event) => {
            event.stopPropagation();
            setSeed(freshSeed());
          }}
        >
          New engraving
        </button>
        <label className="sp-rosette-slider">
          <span>wheel</span>
          <input
            type="range"
            min={0.15}
            max={0.92}
            step={0.01}
            value={ratio}
            onPointerDown={stopSpectraGesture}
            onClick={stopSpectraGesture}
            onChange={handleRatio}
            aria-label="Wheel ratio"
          />
        </label>
        <label className="sp-rosette-slider">
          <span>depth</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={amplitude}
            onPointerDown={stopSpectraGesture}
            onClick={stopSpectraGesture}
            onChange={handleAmplitude}
            aria-label="Modulation depth"
          />
        </label>
      </div>

      <div className="sp-grain" aria-hidden="true" />
    </div>
  );
}
