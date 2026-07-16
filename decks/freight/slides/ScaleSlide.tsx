import { useRef, useState } from "react";
import "./freight.css";
import { SCALE_CARGO, SCALE_PAIRS, type CargoItem, type ScalePair } from "./cargo";
import { barPercent, formatBytes, formatRatio } from "./format";
import { stopFreightGesture } from "./interaction";
import { useCargoWeights } from "./useCargoWeights";

function BarRow({
  item,
  crate,
  bytes,
  masterBytes,
}: {
  item: CargoItem;
  crate: "master" | "compressed";
  bytes?: number;
  masterBytes?: number;
}) {
  const pending = bytes === undefined;

  return (
    <div className="freight-bar-row" data-crate={crate}>
      <span className="freight-bar-label">{item.spec}</span>
      <span className="freight-bar-track">
        <span
          className="freight-bar"
          data-pending={pending || undefined}
          style={{ width: pending ? "100%" : `${barPercent(bytes, masterBytes)}%` }}
        />
      </span>
      <span className="freight-bar-bytes">
        {pending ? <span className="freight-measuring">measuring…</span> : formatBytes(bytes)}
      </span>
    </div>
  );
}

/** The demonstration chip: see the WebP, watch the MP4, hear the AAC. */
function Specimen({ pair }: { pair: ScalePair }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [ringing, setRinging] = useState(false);

  if (pair.id === "motion") {
    return (
      <figure className="freight-specimen">
        <video src={pair.compressed.url} autoPlay muted loop playsInline preload="auto" />
        <span className="freight-specimen-kind">{pair.kind}</span>
      </figure>
    );
  }

  if (pair.id === "image") {
    return (
      <figure className="freight-specimen">
        <img src={pair.compressed.url} alt="The WebP crate of the duotone plate specimen" />
        <span className="freight-specimen-kind">{pair.kind}</span>
      </figure>
    );
  }

  return (
    <figure className="freight-specimen">
      <audio
        ref={audioRef}
        src={pair.compressed.url}
        preload="auto"
        onPlay={() => setRinging(true)}
        onEnded={() => setRinging(false)}
        onPause={() => setRinging(false)}
      />
      <button
        type="button"
        className="freight-button freight-sound-button"
        onPointerDown={stopFreightGesture}
        onClick={(event) => {
          stopFreightGesture(event);
          const audio = audioRef.current;
          if (audio) {
            audio.currentTime = 0;
            void audio.play().catch(() => {
              // A refused play() just leaves the bell unrung.
            });
          }
        }}
      >
        {ringing ? "…" : "Ring"}
      </button>
      <span className="freight-specimen-kind">{pair.kind}</span>
    </figure>
  );
}

/**
 * Slide 03 — the scale. Each row is one specimen packed twice from an
 * identical master; both crates ship in this artifact and are weighed live
 * off their own bytes, so the savings claim carries its own evidence.
 */
export function ScaleSlide() {
  const weights = useCargoWeights(SCALE_CARGO);

  return (
    <div className="freight-slide freight-scale">
      <header className="freight-header">
        <span className="freight-eyebrow">Freight · 03 / the scale</span>
        <strong>Same cargo, two crates</strong>
      </header>

      <div className="freight-scale-rows">
        {SCALE_PAIRS.map((pair) => {
          const masterBytes = weights[pair.master.id];
          const compressedBytes = weights[pair.compressed.id];

          return (
            <div className="freight-pair" key={pair.id}>
              <Specimen pair={pair} />
              <div className="freight-pair-body">
                <div className="freight-pair-meta">
                  <span className="freight-pair-title">
                    {pair.master.file} vs {pair.compressed.file}
                  </span>
                  <span className="freight-ratio">
                    {formatRatio(masterBytes, compressedBytes)} lighter
                  </span>
                </div>
                <div className="freight-pair-bars">
                  <BarRow
                    item={pair.master}
                    crate="master"
                    bytes={masterBytes}
                    masterBytes={masterBytes}
                  />
                  <BarRow
                    item={pair.compressed}
                    crate="compressed"
                    bytes={compressedBytes}
                    masterBytes={masterBytes}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <p className="freight-note">
        Both crates of every pair ride in this one file — the heavy ones are deliberate
        exhibits, encoded from the same master on the bench, weighed here by fetch.
      </p>
    </div>
  );
}
