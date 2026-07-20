import "./freight.css";
import { LOOP, LOOP_ONLY } from "./cargo";
import { formatBytes, wireScheme } from "./format";
import { usePackedReadout, type PackedEntry } from "./usePackedReadout";

/** master → packed for the loop, em dash for a missing side, pulse while pending. */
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
 * Slide 03 — the animated GIF loop, a short breathing zoom cut from the same
 * fractal. GIF has no codec path in the export pipeline, so it passes through
 * uncompressed and inlines as-is; the master is kept small on purpose. It plays
 * itself — no control, no handler — so the slide only weighs the bytes and
 * names the wire they rode in on.
 */
export function GifSlide() {
  const readout = usePackedReadout(LOOP_ONLY);
  const wire = wireScheme(LOOP.url, window.location.href);

  return (
    <div className="freight-slide freight-gif">
      <header className="freight-header">
        <span className="freight-eyebrow">Freight · 03 / gif</span>
        <strong>Embedded loop</strong>
      </header>

      <figure className="freight-loop">
        <img src={LOOP.url} alt="A short looping zoom into the fractal" draggable={false} />
      </figure>

      <div className="freight-controls">
        <span className="freight-readout">
          {LOOP.file} · {LOOP.spec} · <WeightPair entry={readout[LOOP.id]} />
        </span>
        <span className="freight-wire">
          src: <strong>{wire}</strong>{" "}
          {wire === "data:"
            ? "— the loop is embedded in this file"
            : "— served by the dev server"}
        </span>
      </div>

      <p className="freight-note">
        The source file is decks/freight/assets/loop.gif. GIF has no codec in the export
        pipeline, so it passes through and inlines as base64 at whatever size it was committed —
        which is why the master is kept short and small.
      </p>
    </div>
  );
}
