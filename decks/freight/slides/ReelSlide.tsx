import { useEffect, useRef, useState } from "react";
import "./freight.css";
import { REEL, REEL_ONLY } from "./cargo";
import { formatBytes, wireScheme } from "./format";
import { stopFreightGesture } from "./interaction";
import { usePackedReadout, type PackedEntry } from "./usePackedReadout";

/** master → packed for the reel, em dash for a missing side, pulse while pending. */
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
 * Slide 02 — the video master. The reel is a blue-ink Mandelbrot zoom, imported
 * like a module, played inline from the bundled bytes, asking the network for
 * nothing. It is weighed at runtime as master → packed, and the wire readout
 * shows the scheme the bytes actually rode in on.
 */
export function ReelSlide() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(true);
  const readout = usePackedReadout(REEL_ONLY);
  const wire = wireScheme(REEL.url, window.location.href);

  // Autoplay is a courtesy, not a right: reduced-motion viewers get a still
  // frame and the same fenced control. Dev-only StrictMode double-runs this
  // effect harmlessly — it owns no resource, it only settles initial state.
  useEffect(() => {
    const video = videoRef.current;
    if (video && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      video.pause();
    }
  }, []);

  const toggle = () => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    if (video.paused) {
      // The reel autoplays muted (browser policy); rolling it back is a user
      // gesture, so unmute here to let the ethereal track through.
      video.muted = false;
      void video.play().catch(() => {
        // A refused play() (jsdom, strict autoplay policies) leaves the
        // control consistent via the paused state on the next toggle.
      });
    } else {
      video.pause();
    }
  };

  return (
    <div className="freight-slide freight-reel">
      <header className="freight-header">
        <span className="freight-eyebrow">Freight · 02 / video</span>
        <strong>Embedded video</strong>
      </header>

      <figure className="freight-projector">
        <video
          ref={videoRef}
          src={REEL.url}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />
      </figure>

      <div className="freight-controls">
        <button
          type="button"
          className="freight-button"
          onPointerDown={stopFreightGesture}
          onClick={(event) => {
            stopFreightGesture(event);
            toggle();
          }}
        >
          {playing ? "Pause reel" : "Roll reel"}
        </button>
        <span className="freight-readout">
          {REEL.file} · {REEL.spec} · <WeightPair entry={readout[REEL.id]} />
        </span>
        <span className="freight-wire">
          src: <strong>{wire}</strong>{" "}
          {wire === "data:"
            ? "— the video is embedded in this file"
            : "— served by the dev server"}
        </span>
      </div>

      <p className="freight-note">
        The source file is decks/freight/assets/reel.mp4; an exported deck embeds the
        compressed version as a data: URI and loads nothing from the network.
      </p>
    </div>
  );
}
