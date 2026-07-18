import { useState } from "react";
import "./freight.css";
import { PLATES } from "./cargo";
import { formatBytes } from "./format";
import { stopFreightGesture } from "./interaction";
import { usePackedReadout, type PackedEntry } from "./usePackedReadout";

/** master → packed for one plate, em dash for a missing side, pulse while pending. */
function WeightPair({ entry }: { entry: PackedEntry | undefined }) {
  const master = entry?.masterBytes;
  const packed = entry?.packedBytes;
  return (
    <>
      {master !== undefined ? (
        formatBytes(master)
      ) : (
        <span className="freight-measuring">measuring…</span>
      )}{" "}
      →{" "}
      {packed !== undefined ? (
        formatBytes(packed)
      ) : master !== undefined ? (
        "—"
      ) : (
        <span className="freight-measuring">measuring…</span>
      )}
    </>
  );
}

/**
 * Slide 02 — the three image masters in a gallery: thumbnail column plus a main
 * viewer with a very slow Ken Burns drift (pure CSS, static under
 * prefers-reduced-motion). All plate images stay mounted and stacked so a
 * thumbnail click crossfades rather than pops. Captions read like museum
 * labels: the master spec, then master → packed measured from the shipped bytes.
 */
export function PlatesSlide() {
  const [activeId, setActiveId] = useState(PLATES[0].id);
  const readout = usePackedReadout(PLATES);
  const active = PLATES.find((plate) => plate.id === activeId) ?? PLATES[0];

  return (
    <div className="freight-slide freight-plates">
      <header className="freight-header">
        <span className="freight-eyebrow">Freight · 02 / images</span>
        <strong>Embedded images</strong>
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
              {active.spec} · <WeightPair entry={readout[active.id]} />
            </span>
          </figcaption>
        </figure>

        <div className="freight-thumbs" role="group" aria-label="Committed plates">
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
        While authoring you see the source PNGs from decks/freight/assets/; an exported deck
        shows the compressed versions. Both sizes are measured from the actual bytes.
      </p>
    </div>
  );
}
