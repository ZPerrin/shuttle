import { useEffect, useRef, useState } from "react";
import "./freight.css";
import { REEL, REEL_ONLY } from "./cargo";
import { formatBytes } from "./format";
import { stopFreightGesture } from "./interaction";
import { useCargoWeights } from "./useCargoWeights";

/**
 * The wire the bytes arrived on, for the evidence readout only: dev serves
 * cargo over http:, the exported artifact carries it as data:. No behavior
 * may branch on this — playback, weighing, and decoding go through the URL
 * as an opaque handle. Display is the one sanctioned use of the scheme.
 */
const REEL_WIRE = REEL.url.slice(0, REEL.url.indexOf(":") + 1);

/**
 * Slide 02 — the video-cargo proof. The reel is imported like a module,
 * plays inline from the bundled bytes, and asks the network for nothing:
 * pause it, ship the file, play it on a plane.
 */
export function ReelSlide() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(true);
  const weights = useCargoWeights(REEL_ONLY);
  const weight = weights[REEL.id];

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
        <span className="freight-eyebrow">Freight · 02 / the reel</span>
        <strong>Video rides inside</strong>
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
          {REEL.file} · {REEL.spec} ·{" "}
          {weight !== undefined ? (
            formatBytes(weight)
          ) : (
            <span className="freight-measuring">measuring…</span>
          )}
        </span>
        <span className="freight-wire">
          wire: <strong>{REEL_WIRE}</strong>{" "}
          {REEL_WIRE === "data:" ? "— the frames are in this document" : "— dev serves cargo over the network"}
        </span>
      </div>

      <p className="freight-note">
        The reel is imported like any module and weighed off the shipped bytes at runtime.
        In the exported artifact the wire reads data: — the player holds the whole film with
        zero requests in flight.
      </p>
    </div>
  );
}
