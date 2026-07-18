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
 * Slide 04 — the video master. The reel is imported like a module, plays inline
 * from the bundled bytes, and asks the network for nothing. It is weighed at
 * runtime as master → packed, and the wire readout shows the scheme the bytes
 * actually rode in on.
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
        <span className="freight-eyebrow">Freight · 04 / video cargo</span>
        <strong>One reel, played from shipped bytes</strong>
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
          wire: <strong>{wire}</strong>{" "}
          {wire === "data:" ? "— the frames are in this document" : "— dev serves cargo over the network"}
        </span>
      </div>

      <p className="freight-note">
        The reel is imported like a module and weighed at runtime. In the exported artifact the
        wire reads data:.
      </p>
    </div>
  );
}
