import { useState, type CSSProperties } from "react";
import "./product-studio.css";

type Shot = "portrait" | "tabletop" | "motion";
type Material = "graphite" | "silver" | "moss";

const shotDetails: Record<
  Shot,
  { label: string; eyebrow: string; aperture: string; distance: string }
> = {
  portrait: {
    label: "Soft portrait",
    eyebrow: "Skin / quiet falloff",
    aperture: "ƒ 2.8",
    distance: "1.2 m",
  },
  tabletop: {
    label: "Hard tabletop",
    eyebrow: "Object / sharp edge",
    aperture: "ƒ 8",
    distance: "0.6 m",
  },
  motion: {
    label: "Frozen motion",
    eyebrow: "Action / short pulse",
    aperture: "ƒ 4",
    distance: "2.4 m",
  },
};

const materials: { id: Material; label: string }[] = [
  { id: "graphite", label: "Night graphite" },
  { id: "silver", label: "Soft silver" },
  { id: "moss", label: "Field moss" },
];

const stopProductGesture = (event: { stopPropagation: () => void }) =>
  event.stopPropagation();

export function ProductStudioSlide() {
  const [shot, setShot] = useState<Shot>("portrait");
  const [material, setMaterial] = useState<Material>("graphite");
  const [intensity, setIntensity] = useState(68);
  const [inKit, setInKit] = useState(false);
  const activeShot = shotDetails[shot];
  const intensityRatio = intensity / 100;
  const intensityStyle = {
    "--product-glow-size": `${24 + intensityRatio * 24}%`,
    "--product-glow-blur": `${26 + intensityRatio * 30}px`,
    "--product-glow-opacity": 0.18 + intensityRatio * 0.34,
    "--product-ring-opacity": 0.2 + intensityRatio * 0.8,
  } as CSSProperties;

  return (
    <div
      className="websites-product"
      data-shot={shot}
      data-material={material}
      data-intensity={intensity}
      data-testid="websites-product"
      style={intensityStyle}
      onPointerDown={stopProductGesture}
      onWheelCapture={stopProductGesture}
    >
      <header className="websites-product-nav">
        <button type="button" className="websites-product-brand">
          <span>APERTURE</span>
          <i>◉</i>
          <span>WORKS</span>
        </button>
        <nav aria-label="Product sections">
          <button type="button" className="is-active">
            Halo One
          </button>
          <button type="button">Field notes</button>
          <button type="button">Support</button>
        </nav>
        <button
          type="button"
          className="websites-kit"
          aria-pressed={inKit}
          onClick={() => setInKit((current) => !current)}
        >
          {inKit ? "In your kit · 01" : "Add to kit"}
        </button>
      </header>

      <main className="websites-product-main">
        <section className="websites-product-copy" aria-labelledby="websites-product-title">
          <p>Portable light system / 01</p>
          <h1
            id="websites-product-title"
            aria-label="Shape the light. Keep the moment."
          >
            Shape the light.
            <br />
            Keep the <em>moment.</em>
          </h1>
          <p>
            A palm-sized continuous light with a one-frame pulse. Halo One remembers
            your last scene, not your last menu.
          </p>
          <div className="websites-product-price">
            <strong>$680</strong>
            <span>Body, lens, and field case</span>
          </div>
        </section>

        <section
          className="websites-product-stage"
          aria-label="Interactive Halo One product preview"
        >
          <div className="websites-product-light" aria-hidden="true" />
          <div
            className="websites-product-orbit websites-product-orbit-a"
            aria-hidden="true"
          />
          <div
            className="websites-product-orbit websites-product-orbit-b"
            aria-hidden="true"
          />
          <div className="websites-product-device" aria-hidden="true">
            <span className="websites-product-ring">
              <i />
            </span>
            <span className="websites-product-body">
              <i>AW</i>
              <b />
            </span>
            <span className="websites-product-foot" />
          </div>
          <div className="websites-product-coordinate websites-product-coordinate-left">
            <span>Output</span>
            <strong>{intensity}%</strong>
          </div>
          <div className="websites-product-coordinate websites-product-coordinate-right">
            <span>Scene</span>
            <strong>{activeShot.label}</strong>
          </div>
          <p className="websites-product-drag">Choose a scene to reshape the stage</p>
        </section>

        <aside className="websites-product-controls" aria-label="Product controls">
          <div className="websites-product-control-head">
            <div>
              <span>Live setup</span>
              <strong>{activeShot.label}</strong>
            </div>
            <span className="websites-product-status">
              <i />
              Ready
            </span>
          </div>

          <div className="websites-shot-list">
            {(Object.keys(shotDetails) as Shot[]).map((option, index) => (
              <button
                type="button"
                key={option}
                className={shot === option ? "is-active" : ""}
                aria-label={shotDetails[option].label}
                aria-pressed={shot === option}
                onClick={() => setShot(option)}
              >
                <span>0{index + 1}</span>
                <span>
                  <strong>{shotDetails[option].label}</strong>
                  <small>{shotDetails[option].eyebrow}</small>
                </span>
                <i aria-hidden="true">↗</i>
              </button>
            ))}
          </div>

          <div className="websites-product-readout">
            <div>
              <span>Aperture</span>
              <strong>{activeShot.aperture}</strong>
            </div>
            <div>
              <span>Working distance</span>
              <strong>{activeShot.distance}</strong>
            </div>
          </div>

          <label className="websites-product-slider">
            <span>
              <b>Light output</b>
              <output>{intensity}%</output>
            </span>
            <input
              type="range"
              min="20"
              max="100"
              value={intensity}
              aria-label="Light output"
              onChange={(event) => setIntensity(Number(event.target.value))}
            />
          </label>

          <div className="websites-materials">
            <span>Finish</span>
            <div>
              {materials.map((option) => (
                <button
                  type="button"
                  key={option.id}
                  className={material === option.id ? "is-active" : ""}
                  aria-label={option.label}
                  aria-pressed={material === option.id}
                  data-material={option.id}
                  onClick={() => setMaterial(option.id)}
                >
                  <span />
                </button>
              ))}
            </div>
          </div>
        </aside>
      </main>

      <footer className="websites-product-footer">
        <span>Designed for crews of one</span>
        <span>02:14 remaining at current output</span>
        <span>Ships in 2–3 days</span>
      </footer>
    </div>
  );
}
