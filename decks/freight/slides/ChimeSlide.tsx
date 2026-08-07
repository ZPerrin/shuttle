import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useSlideLifecycle } from "../../../webapp/src/slides/slideLifecycle";
import "./freight.css";
import { CHIME, CHIME_ONLY } from "./cargo";
import { formatBytes } from "./format";
import { stopFreightGesture } from "./interaction";
import { usePackedReadout, type PackedEntry } from "./usePackedReadout";
import { downsamplePeaks, peaksToPath, type WavePeak } from "./waveform";

const WAVE_WIDTH = 720;
const WAVE_HEIGHT = 180;
const WAVE_BUCKETS = 220;

const COUNT = new Intl.NumberFormat("en-US");

type DecodedChime = {
  peaks: WavePeak[];
  duration: number;
  sampleRate: number;
  sampleCount: number;
};

/** master → packed for the chime, em dash for a missing side, pulse while pending. */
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
 * Slide 05 — the audio master, the deck's last embed. The centerpiece is the
 * waveform, drawn as SVG
 * from the samples actually decoded out of the shipped bytes (fetch →
 * arrayBuffer → decodeAudioData), which is the proof the asset round-trips as
 * data and not merely as a src attribute.
 *
 * Active owners decode through an OfflineAudioContext when available, without
 * retaining the context or AudioBuffer after the SVG data is derived. Playback
 * itself goes through a plain <audio> element whose play() is only ever called
 * from the active Ring control, satisfying autoplay policies.
 */
export function ChimeSlide() {
  const lifecycle = useSlideLifecycle();
  const [decoded, setDecoded] = useState<DecodedChime | null>(null);
  const [decodeFailed, setDecodeFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [playbackFailed, setPlaybackFailed] = useState(false);
  const [sweep, setSweep] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(null);
  const activeRef = useRef(lifecycle.isActive);
  const playbackFailedRef = useRef(false);
  const analysisTokenRef = useRef(0);
  const playbackTokenRef = useRef(0);
  const allowedPlaybackRef = useRef<number | null>(null);
  const readout = usePackedReadout(CHIME_ONLY);

  activeRef.current = lifecycle.isActive;
  playbackFailedRef.current = playbackFailed;

  const settlePlaying = useCallback((next: boolean) => {
    setPlaying(next);
  }, []);

  useEffect(() => {
    if (!lifecycle.isActive || decoded || decodeFailed) {
      return;
    }

    const token = ++analysisTokenRef.current;
    const controller = new AbortController();
    const offline = typeof OfflineAudioContext !== "undefined" ? OfflineAudioContext : undefined;
    const online = typeof AudioContext !== "undefined" ? AudioContext : undefined;
    let onlineContext: AudioContext | null = null;
    let onlineClosed = false;

    const isCurrent = () =>
      activeRef.current && token === analysisTokenRef.current;
    const closeOnline = () => {
      if (!onlineContext || onlineClosed) {
        return;
      }
      const context = onlineContext;
      onlineContext = null;
      onlineClosed = true;
      try {
        void Promise.resolve(context.close()).catch(() => undefined);
      } catch {
        // A context that is already closed is still retired for this attempt.
      }
    };

    if (typeof fetch !== "function" || (!offline && !online)) {
      setDecodeFailed(true);
      return () => {
        if (analysisTokenRef.current === token) {
          analysisTokenRef.current += 1;
        }
        controller.abort();
        closeOnline();
      };
    }

    void (async () => {
      try {
        const response = await fetch(CHIME.url, { signal: controller.signal });
        if (!isCurrent()) {
          return;
        }
        const shippedBytes = await response.arrayBuffer();
        if (!isCurrent()) {
          return;
        }
        let buffer: AudioBuffer;
        if (offline) {
          buffer = await new offline(1, 1, 44100).decodeAudioData(shippedBytes);
        } else {
          onlineContext = new online!();
          buffer = await onlineContext.decodeAudioData(shippedBytes);
        }
        if (!isCurrent()) {
          return;
        }
        const channel = buffer.getChannelData(0);
        setDecoded({
          peaks: downsamplePeaks(channel, WAVE_BUCKETS),
          duration: buffer.duration,
          sampleRate: buffer.sampleRate,
          sampleCount: channel.length,
        });
      } catch {
        if (isCurrent()) {
          setDecodeFailed(true);
        }
      } finally {
        closeOnline();
      }
    })();

    return () => {
      if (analysisTokenRef.current === token) {
        analysisTokenRef.current += 1;
      }
      controller.abort();
      closeOnline();
    };
  }, [decodeFailed, decoded, lifecycle.isActive]);

  const resetAudio = useCallback((audio: HTMLAudioElement) => {
    audio.pause();
    try {
      audio.currentTime = 0;
    } catch {
      // Some incomplete media implementations reject currentTime assignment.
    }
  }, []);

  const stopPlayback = useCallback(() => {
    playbackTokenRef.current += 1;
    allowedPlaybackRef.current = null;
    const audio = audioRef.current;
    if (audio) {
      resetAudio(audio);
    }
    settlePlaying(false);
  }, [resetAudio, settlePlaying]);

  useEffect(() => {
    activeRef.current = lifecycle.isActive;
    if (!lifecycle.isActive) {
      stopPlayback();
    }
    return () => {
      activeRef.current = false;
      stopPlayback();
    };
  }, [lifecycle.isActive, stopPlayback]);

  const ring = () => {
    const audio = audioRef.current;
    if (!audio || !lifecycle.isActive || playbackFailedRef.current) {
      return;
    }
    const token = ++playbackTokenRef.current;
    allowedPlaybackRef.current = token;
    try {
      audio.currentTime = 0;
    } catch {
      // Playback can still be attempted when a partial implementation cannot seek.
    }
    setSweep((count) => count + 1);
    let playResult: Promise<void>;
    try {
      // Keep play() synchronous with the Ring click for user-activation policy.
      playResult = audio.play();
    } catch {
      allowedPlaybackRef.current = null;
      settlePlaying(false);
      return;
    }
    void Promise.resolve(playResult).then(
      () => {
        if (token !== playbackTokenRef.current) {
          if (allowedPlaybackRef.current === null) {
            resetAudio(audio);
          }
          return;
        }
        if (!activeRef.current || playbackFailedRef.current) {
          allowedPlaybackRef.current = null;
          resetAudio(audio);
          settlePlaying(false);
        }
      },
      () => {
        if (token !== playbackTokenRef.current) {
          return;
        }
        allowedPlaybackRef.current = null;
        settlePlaying(false);
      },
    );
  };

  const decodeLabel = decoded
    ? `${COUNT.format(decoded.sampleCount)} samples · ${COUNT.format(decoded.sampleRate)} Hz · ${decoded.duration.toFixed(2)} s`
    : decodeFailed
      ? "decode unavailable in this environment"
      : "decoding shipped bytes…";

  return (
    <div className="freight-slide freight-chime">
      <header className="freight-header">
        <span className="freight-eyebrow">Freight · 05 / audio</span>
        <strong>Embedded audio</strong>
      </header>

      <div
        className="freight-wave-panel"
        data-playing={playing ? "true" : "false"}
        style={{ "--freight-chime-s": `${decoded ? decoded.duration : 1.8}s` } as CSSProperties}
      >
        <svg
          className="freight-wave"
          viewBox={`0 0 ${WAVE_WIDTH} ${WAVE_HEIGHT}`}
          preserveAspectRatio="none"
          role="img"
          aria-label="Waveform of the chime, drawn from its decoded samples"
        >
          <line
            className="freight-wave-mid"
            x1={0}
            y1={WAVE_HEIGHT / 2}
            x2={WAVE_WIDTH}
            y2={WAVE_HEIGHT / 2}
          />
          {decoded ? (
            <path className="freight-wave-band" d={peaksToPath(decoded.peaks, WAVE_WIDTH, WAVE_HEIGHT)} />
          ) : null}
        </svg>
        {playing ? <span key={sweep} className="freight-playhead" aria-hidden="true" /> : null}
        {!decoded ? (
          <span className="freight-wave-status">
            <span className={decodeFailed ? undefined : "freight-measuring"}>{decodeLabel}</span>
          </span>
        ) : null}
      </div>

      <div className="freight-chime-controls">
        <button
          type="button"
          className="freight-button"
          disabled={playbackFailed}
          onPointerDown={(event) => {
            if (lifecycle.isActive) {
              stopFreightGesture(event);
            }
          }}
          onClick={(event) => {
            if (!lifecycle.isActive || playbackFailed) {
              return;
            }
            stopFreightGesture(event);
            ring();
          }}
        >
          {playbackFailed ? "Audio unavailable" : playing ? "Ring again" : "Ring the chime"}
        </button>
        <span className="freight-readout">
          {CHIME.file} · <WeightPair entry={readout[CHIME.id]} />
          {decoded ? ` · ${decodeLabel}` : ""}
        </span>
      </div>

      <p className="freight-note freight-chime-note">
        The waveform is drawn from audio samples decoded from the embedded file — while
        authoring that is decks/freight/assets/chime.wav; in an exported deck it is the
        compressed version.
      </p>

      <audio
        ref={audioRef}
        src={CHIME.url}
        preload="auto"
        onPlay={() => {
          const audio = audioRef.current;
          if (
            !audio ||
            !activeRef.current ||
            playbackFailedRef.current ||
            allowedPlaybackRef.current === null
          ) {
            if (audio) {
              resetAudio(audio);
            }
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
        onEnded={() => {
          allowedPlaybackRef.current = null;
          settlePlaying(false);
        }}
        onError={() => {
          playbackFailedRef.current = true;
          setPlaybackFailed(true);
          stopPlayback();
        }}
      />
    </div>
  );
}
