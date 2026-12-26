import { useCallback, useEffect, useRef, useState } from "react";
import { useSlideLifecycle } from "../../../webapp/src/slides/slideLifecycle";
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
  const lifecycle = useSlideLifecycle();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reducedMotion] = useState(() =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const intentRef = useRef<
    "muted-autoplay" | "user-playing" | "user-paused" | "gesture-required" | "failed"
  >("muted-autoplay");
  const activeRef = useRef(lifecycle.isActive);
  const playingRef = useRef(false);
  const attemptTokenRef = useRef(0);
  const allowedAttemptRef = useRef<number | null>(null);
  const readout = usePackedReadout(REEL_ONLY);
  const wire = wireScheme(REEL.url, window.location.href);

  activeRef.current = lifecycle.isActive;

  const settlePlaying = useCallback((next: boolean) => {
    playingRef.current = next;
    setPlaying(next);
  }, []);

  const attemptPlay = useCallback(
    (video: HTMLVideoElement, source: "autoplay" | "user") => {
      if (
        !activeRef.current ||
        intentRef.current === "failed" ||
        (source === "autoplay" &&
          (intentRef.current !== "muted-autoplay" || !video.muted))
      ) {
        return;
      }

      const token = ++attemptTokenRef.current;
      allowedAttemptRef.current = token;
      let playResult: Promise<void>;
      try {
        // Keep this synchronous for the user path so the browser can associate
        // unmuted playback with the control gesture.
        playResult = video.play();
      } catch {
        allowedAttemptRef.current = null;
        intentRef.current = "user-paused";
        settlePlaying(false);
        return;
      }

      void Promise.resolve(playResult).then(
        () => {
          if (token !== attemptTokenRef.current) {
            // A newer allowed attempt may already own this same retained
            // element (notably StrictMode replay). Otherwise a stale success
            // must not revive paused or inactive media.
            if (allowedAttemptRef.current === null) {
              video.pause();
            }
            return;
          }
          if (
            !activeRef.current ||
            intentRef.current === "failed" ||
            (source === "autoplay" && !video.muted)
          ) {
            allowedAttemptRef.current = null;
            video.pause();
            settlePlaying(false);
          }
        },
        () => {
          if (token !== attemptTokenRef.current) {
            return;
          }
          allowedAttemptRef.current = null;
          if (intentRef.current !== "failed") {
            intentRef.current = "user-paused";
          }
          settlePlaying(false);
        },
      );
    },
    [settlePlaying],
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }

    activeRef.current = lifecycle.isActive;
    const deactivate = () => {
      activeRef.current = false;
      attemptTokenRef.current += 1;
      allowedAttemptRef.current = null;
      if (intentRef.current === "user-playing") {
        intentRef.current = "gesture-required";
      }
      video.pause();
      settlePlaying(false);
    };

    if (
      lifecycle.isActive &&
      !reducedMotion &&
      intentRef.current === "muted-autoplay" &&
      video.muted
    ) {
      attemptPlay(video, "autoplay");
    } else if (!lifecycle.isActive) {
      deactivate();
    }

    return deactivate;
  }, [attemptPlay, lifecycle.isActive, reducedMotion, settlePlaying]);

  const toggle = () => {
    const video = videoRef.current;
    if (!video || !lifecycle.isActive || intentRef.current === "failed") {
      return;
    }
    if (video.paused && !playingRef.current) {
      // The reel autoplays muted (browser policy); rolling it back is a user
      // gesture, so unmute here to let the ethereal track through.
      intentRef.current = "user-playing";
      video.muted = false;
      attemptPlay(video, "user");
    } else {
      attemptTokenRef.current += 1;
      allowedAttemptRef.current = null;
      intentRef.current = "user-paused";
      video.pause();
      settlePlaying(false);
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
          muted
          loop
          playsInline
          preload="auto"
          onPlay={() => {
            const video = videoRef.current;
            const intent = intentRef.current;
            const allowed =
              activeRef.current &&
              intent !== "failed" &&
              (intent === "user-playing" ||
                (intent === "muted-autoplay" && Boolean(video?.muted)));
            if (!video || !allowed) {
              video?.pause();
              settlePlaying(false);
              return;
            }
            settlePlaying(true);
          }}
          onPause={() => {
            if (activeRef.current) {
              settlePlaying(false);
            }
          }}
          onError={() => {
            const video = videoRef.current;
            attemptTokenRef.current += 1;
            allowedAttemptRef.current = null;
            intentRef.current = "failed";
            video?.pause();
            settlePlaying(false);
            setFailed(true);
          }}
        />
      </figure>

      <div className="freight-controls">
        <button
          type="button"
          className="freight-button"
          disabled={failed}
          onPointerDown={(event) => {
            if (lifecycle.isActive) {
              stopFreightGesture(event);
            }
          }}
          onClick={(event) => {
            if (!lifecycle.isActive || failed) {
              return;
            }
            stopFreightGesture(event);
            toggle();
          }}
        >
          {failed ? "Video unavailable" : playing ? "Pause reel" : "Roll reel"}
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
