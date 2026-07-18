import { useState } from "react";
import "./freight.css";
import { PLATES } from "./cargo";
import { formatBytes } from "./format";
import { stopFreightGesture } from "./interaction";
import { useCargoWeights } from "./useCargoWeights";

/**
 * Slide 03 — the three bundled WebP plates in a gallery: thumbnail column plus
 * a main viewer with a very slow Ken Burns drift (pure CSS, static under
 * prefers-reduced-motion). All plate images stay mounted and stacked so a
 * thumbnail click crossfades rather than pops. Captions read like museum
 * labels, with the weight measured from the shipped bytes.
 */
export function PlatesSlide() {
  const [activeId, setActiveId] = useState(PLATES[0].id);
  const weights = useCargoWeights(PLATES);
  const active = PLATES.find((plate) => plate.id === activeId) ?? PLATES[0];

  return (
    <div className="freight-slide freight-plates">
      <header className="freight-header">
        <span className="freight-eyebrow">Freight · 03 / the plates</span>
        <strong>Raster cargo, unpacked</strong>
      </header>

      <div className="freight-gallery">
        <figure className="freight-viewer">
          {PLATES.map((plate) => (
            <img
              key={plate.id}
              src={plate.url}
              alt={plate.title}
              className={plate.id === active.id ? "is-active" : undefined}
              draggable={false}
            />
          ))}
          <figcaption className="freight-label">
            <strong>{active.title}</strong>
            <span>
              {active.spec} ·{" "}
              {weights[active.id] !== undefined ? (
                formatBytes(weights[active.id])
              ) : (
                <span className="freight-measuring">measuring…</span>
              )}
            </span>
          </figcaption>
        </figure>

        <div className="freight-thumbs" role="group" aria-label="Bundled plates">
          {PLATES.map((plate, index) => (
            <button
              key={plate.id}
              type="button"
              className="freight-thumb"
              aria-pressed={plate.id === active.id}
              onPointerDown={stopFreightGesture}
              onClick={(event) => {
                event.stopPropagation();
                setActiveId(plate.id);
              }}
            >
              <img src={plate.url} alt={plate.title} draggable={false} />
              <span>{String(index + 1).padStart(2, "0")}</span>
            </button>
          ))}
        </div>
      </div>

      <p className="freight-note freight-plates-note">
        Three plates, zero requests — each pixel decoded from bytes riding in the hold,
        packed per the doctrine before they were crated.
      </p>
    </div>
  );
}
