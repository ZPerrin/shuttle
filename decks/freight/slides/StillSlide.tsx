import { useState } from "react";
import "./freight.css";
import { STILLS } from "./cargo";
import { formatBytes } from "./format";
import { stopFreightGesture } from "./interaction";
import { usePackedReadout, type PackedEntry } from "./usePackedReadout";

/** master → packed for one still, em dash for a missing side, pulse while pending. */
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
 * Slide 04 — the still frames, three images drawn from the fractal zoom, in a
 * gallery: thumbnail column plus a main viewer with a very slow Ken Burns drift
 * (pure CSS, static under prefers-reduced-motion). All stills stay mounted and
 * stacked so a thumbnail click crossfades rather than pops. Captions read like
 * museum labels: the master spec, then master → packed measured from the
 * shipped bytes.
 */
export function StillSlide() {
  const [activeId, setActiveId] = useState(STILLS[0].id);
  const readout = usePackedReadout(STILLS);
  const active = STILLS.find((still) => still.id === activeId) ?? STILLS[0];

  return (
    <div className="freight-slide freight-still">
      <header className="freight-header">
        <span className="freight-eyebrow">Freight · 04 / stills</span>
        <strong>Embedded stills</strong>
      </header>

      <div className="freight-gallery">
        <figure className="freight-viewer">
          {STILLS.map((still) => (
            <img
              key={still.id}
              src={still.url}
              alt={still.title}
              className={still.id === active.id ? "is-active" : undefined}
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

        <div className="freight-thumbs" role="group" aria-label="Committed stills">
          {STILLS.map((still, index) => (
            <button
              key={still.id}
              type="button"
              className="freight-thumb"
              aria-pressed={still.id === active.id}
              onPointerDown={stopFreightGesture}
              onClick={(event) => {
                event.stopPropagation();
                setActiveId(still.id);
              }}
            >
              <img src={still.url} alt={still.title} draggable={false} />
              <span>{String(index + 1).padStart(2, "0")}</span>
            </button>
          ))}
        </div>
      </div>

      <p className="freight-note freight-still-note">
        The stills are frames from the same fractal zoom as the reel. While authoring you see
        the source PNGs from decks/freight/assets/; an exported deck shows the compressed
        versions. Both sizes are measured from the actual bytes.
      </p>
    </div>
  );
}
