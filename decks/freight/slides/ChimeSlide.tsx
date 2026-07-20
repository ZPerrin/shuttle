import { useEffect, useRef, useState, type CSSProperties } from "react";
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
 * Decoding happens on mount through an OfflineAudioContext, which is not gated
 * by autoplay policy — no AudioContext has to exist before the first user
 * gesture. Playback itself goes through a plain <audio> element whose play() is
 * only ever called from a click, satisfying autoplay policies.
 */
export function ChimeSlide() {
  const [decoded, setDecoded] = useState<DecodedChime | null>(null);
  const [decodeFailed, setDecodeFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [sweep, setSweep] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(null);
  const readout = usePackedReadout(CHIME_ONLY);

  useEffect(() => {
    // jsdom and very old browsers: no fetch or Web Audio — the plot simply
    // stays in its "decoding…" state and the slide never throws.
    if (typeof fetch !== "function") {
      return;
    }
    const offline = typeof OfflineAudioContext !== "undefined" ? OfflineAudioContext : undefined;
    const online = typeof AudioContext !== "undefined" ? AudioContext : undefined;
    if (!offline && !online) {
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(CHIME.url);
        const shippedBytes = await response.arrayBuffer();
        let buffer: AudioBuffer;
        if (offline) {
          buffer = await new offline(1, 1, 44100).decodeAudioData(shippedBytes);
        } else {
          const context = new online!();
          buffer = await context.decodeAudioData(shippedBytes);
          void context.close();
        }
        if (cancelled) {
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
        if (!cancelled) {
          setDecodeFailed(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const ring = () => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }
    audio.currentTime = 0;
    setSweep((count) => count + 1);
    void audio.play().catch(() => setPlaying(false));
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
          onPointerDown={stopFreightGesture}
          onClick={(event) => {
            event.stopPropagation();
            ring();
          }}
        >
          {playing ? "Ring again" : "Ring the chime"}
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
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
    </div>
  );
}
