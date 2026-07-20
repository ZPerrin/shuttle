import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  DEFAULT_EXPORT_SETTINGS,
  type AudioPacking,
  type ExportSettings,
  type ImagePacking,
  type VideoPacking,
} from "../persistence/exportSidecar";
import {
  fetchExportStatus,
  requestTranscode,
  runExport,
  saveExportSettings,
  type ExportServiceStatus,
  type TranscodeReport,
} from "../persistence/exportClient";
import { deckCatalog } from "../decks/registry";
import { postNotice } from "./notices";

const TRANSCODE_DEBOUNCE_MS = 400;

// Every kind carries a live value even when its toggle is off, so unchecking a
// kind omits it from the payload while its controls keep the last value ready
// to restore on re-check.
const KIND_DEFAULTS = {
  image: DEFAULT_EXPORT_SETTINGS.image as ImagePacking,
  audio: DEFAULT_EXPORT_SETTINGS.audio as AudioPacking,
  video: DEFAULT_EXPORT_SETTINGS.video as VideoPacking,
};

type KindValues = { image: ImagePacking; audio: AudioPacking; video: VideoPacking };
type KindToggles = { image: boolean; audio: boolean; video: boolean };

/** Weigh a byte count for the palette: bytes under 1 KB, else KB or MB to one decimal. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Only the checked kinds ship to save/transcode; an absent kind is pass-through. */
function buildSettings(values: KindValues, toggles: KindToggles): ExportSettings {
  return {
    version: 1,
    ...(toggles.image ? { image: values.image } : {}),
    ...(toggles.audio ? { audio: values.audio } : {}),
    ...(toggles.video ? { video: values.video } : {}),
  };
}

type ExportPaletteProps = {
  deckId: string;
  onDismiss: () => void;
};

export function ExportPalette({ deckId, onDismiss }: ExportPaletteProps) {
  const [selectedDeckId, setSelectedDeckId] = useState(deckId);
  const [status, setStatus] = useState<ExportServiceStatus | null>(null);
  const [values, setValues] = useState<KindValues>(KIND_DEFAULTS);
  // All kinds compress on summon; unchecking omits that kind from the payload.
  const [toggles, setToggles] = useState<KindToggles>({ image: true, audio: true, video: true });
  const [report, setReport] = useState<TranscodeReport | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [deckQuery, setDeckQuery] = useState("");
  const [isDeckMenuOpen, setDeckMenuOpen] = useState(false);
  const [deckHighlight, setDeckHighlight] = useState(0);
  const debounceRef = useRef<number | null>(null);
  const requestSeqRef = useRef(0);

  // Prefer the latest transcode's view of the bench; fall back to the mount probe.
  const toolsAvailable = report?.toolsAvailable ?? status?.toolsAvailable ?? false;

  // Probe and transcode for the currently selected deck; re-runs whenever the
  // selector switches decks, so the BOM and toggles track the focused deck.
  useEffect(() => {
    if (typeof fetch !== "function") {
      return;
    }

    let cancelled = false;

    setToggles({ image: true, audio: true, video: true });
    setRunError(null);

    void fetchExportStatus(selectedDeckId).then((next) => {
      if (cancelled) {
        return;
      }

      setStatus(next);
      const sidecar = next.settings ?? DEFAULT_EXPORT_SETTINGS;
      const nextValues: KindValues = {
        image: sidecar.image ?? KIND_DEFAULTS.image,
        audio: sidecar.audio ?? KIND_DEFAULTS.audio,
        video: sidecar.video ?? KIND_DEFAULTS.video,
      };
      setValues(nextValues);

      // Transcode whenever the service is up: even a toolless bench answers with
      // master weights, so the rows list masters instead of rendering nothing.
      if (next.available) {
        const payload = buildSettings(nextValues, { image: true, audio: true, video: true });
        const seq = ++requestSeqRef.current;
        void requestTranscode(selectedDeckId, payload).then((nextReport) => {
          if (!cancelled && seq === requestSeqRef.current) {
            setReport(nextReport);
          }
        });
      }
    });

    return () => {
      cancelled = true;
      // Cancel any in-flight settings debounce so it cannot land the previous
      // deck's report under the newly selected deck.
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, [selectedDeckId]);

  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, []);

  function applyChange(nextValues: KindValues, nextToggles: KindToggles) {
    setValues(nextValues);
    setToggles(nextToggles);
    const payload = buildSettings(nextValues, nextToggles);
    void saveExportSettings(selectedDeckId, payload);

    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }

    debounceRef.current = window.setTimeout(() => {
      const seq = ++requestSeqRef.current;
      void requestTranscode(selectedDeckId, payload).then((nextReport) => {
        if (seq === requestSeqRef.current) {
          setReport(nextReport);
        }
      });
    }, TRANSCODE_DEBOUNCE_MS);
  }

  // Numeric fields hold a transient draft string while the user types, so an
  // emptied field shows blank (not the clamped minimum) and never writes the
  // sidecar; a valid parse commits the clamped value, and blur drops the draft.
  function numericValue(key: string, committed: number): string {
    return drafts[key] ?? String(committed);
  }
  function onNumericChange(
    key: string,
    min: number,
    max: number,
    commit: (value: number) => void,
  ) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const raw = event.currentTarget.value;
      setDrafts((prev) => ({ ...prev, [key]: raw }));
      const parsed = Number(raw);
      if (raw.trim() !== "" && Number.isFinite(parsed)) {
        commit(clamp(Math.round(parsed), min, max));
      }
    };
  }
  function onNumericBlur(key: string) {
    return () => {
      setDrafts((prev) => {
        if (!(key in prev)) {
          return prev;
        }
        const next = { ...prev };
        delete next[key];
        return next;
      });
    };
  }

  function toggleKind(kind: keyof KindToggles) {
    applyChange(values, { ...toggles, [kind]: !toggles[kind] });
  }

  function updateImage(patch: Partial<ImagePacking>) {
    applyChange({ ...values, image: { ...values.image, ...patch } }, toggles);
  }

  function updateAudio(patch: Partial<AudioPacking>) {
    applyChange({ ...values, audio: { ...values.audio, ...patch } }, toggles);
  }

  function updateVideo(patch: Partial<VideoPacking>) {
    applyChange({ ...values, video: { ...values.video, ...patch } }, toggles);
  }

  async function handleExport() {
    setIsRunning(true);
    const result = await runExport(selectedDeckId);
    setIsRunning(false);

    if ("error" in result) {
      setRunError(result.error);
      return;
    }

    // Success speaks through the notice layer, not an inline line.
    setRunError(null);
    postNotice(`Exported ${result.artifactPath} · ${formatBytes(result.artifactBytes)}`);
  }

  // Rows list masters whenever a report has landed; the packed column and totals
  // degrade to a bench-unavailable note when the tools are absent.
  const items = report?.items ?? [];
  const masterTotal = items.reduce((sum, item) => sum + item.masterBytes, 0);
  const packedTotal = items.reduce(
    (sum, item) => sum + (item.packedBytes ?? item.masterBytes),
    0,
  );
  // The base64 in-HTML weight: every packed byte ships at 4/3 in the artifact.
  const shippedEstimate = Math.round((packedTotal * 4) / 3);

  const selectedMeta = deckCatalog.find((meta) => meta.id === selectedDeckId);
  const selectedLabel = selectedMeta?.title ?? selectedDeckId;
  const deckMatches = useMemo(() => {
    const needle = deckQuery.trim().toLowerCase();

    if (!needle) {
      return deckCatalog;
    }

    return deckCatalog.filter(
      (meta) =>
        meta.id.toLowerCase().includes(needle) || meta.title.toLowerCase().includes(needle),
    );
  }, [deckQuery]);
  const deckActiveIndex = Math.min(deckHighlight, Math.max(0, deckMatches.length - 1));

  function pickDeck(id: string) {
    setSelectedDeckId(id);
    setDeckQuery("");
    setDeckMenuOpen(false);
    setDeckHighlight(0);
  }

  function handleDeckKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setDeckMenuOpen(true);
      setDeckHighlight(Math.min(deckActiveIndex + 1, deckMatches.length - 1));
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setDeckMenuOpen(true);
      setDeckHighlight(Math.max(deckActiveIndex - 1, 0));
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      const meta = deckMatches[deckActiveIndex];

      if (meta) {
        pickDeck(meta.id);
      }
    }
  }

  function fence(event: ReactPointerEvent) {
    event.stopPropagation();
  }

  return (
    <div className="export-palette" onPointerDown={fence}>
      <header className="export-palette-heading">
        <div className="export-palette-deck">
          <span>Deck</span>
          <strong>{selectedLabel}</strong>
          <input
            className="export-palette-deck-input"
            aria-label="Select deck"
            placeholder="Type to select a deck…"
            value={deckQuery}
            onPointerDown={fence}
            onFocus={() => setDeckMenuOpen(true)}
            onBlur={() => setDeckMenuOpen(false)}
            onChange={(event) => {
              setDeckQuery(event.currentTarget.value);
              setDeckMenuOpen(true);
              setDeckHighlight(0);
            }}
            onKeyDown={handleDeckKeyDown}
          />
          {isDeckMenuOpen ? (
            <div className="export-palette-deck-list" role="listbox" aria-label="Decks">
              {deckMatches.map((meta, index) => (
                <button
                  key={meta.id}
                  type="button"
                  role="option"
                  aria-selected={meta.id === selectedDeckId}
                  className={`export-palette-deck-option${
                    index === deckActiveIndex ? " export-palette-deck-option-active" : ""
                  }`}
                  onPointerDown={fence}
                  // Keep the input focused through the pick so its blur cannot
                  // tear the list down before the click lands.
                  onMouseDown={(event) => event.preventDefault()}
                  onPointerEnter={() => setDeckHighlight(index)}
                  onClick={() => pickDeck(meta.id)}
                >
                  {meta.title}
                </button>
              ))}
              {deckMatches.length === 0 ? (
                <p className="export-palette-deck-empty">No matching deck</p>
              ) : null}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className="export-palette-close"
          aria-label="Close export"
          onPointerDown={fence}
          onClick={onDismiss}
        >
          Close
        </button>
      </header>

      <div className="export-palette-controls">
        <div className="export-palette-group">
          <label className="export-palette-toggle">
            <input
              type="checkbox"
              aria-label="compress image"
              checked={toggles.image}
              onPointerDown={fence}
              onChange={() => toggleKind("image")}
            />
            <span>compress images</span>
          </label>
          <label className="export-palette-field">
            <span>Image codec</span>
            <select
              aria-label="Image codec"
              disabled={!toggles.image}
              value={values.image.codec}
              onPointerDown={fence}
              onChange={(event) =>
                updateImage({ codec: event.currentTarget.value as ImagePacking["codec"] })
              }
            >
              <option value="webp">webp</option>
              <option value="avif">avif</option>
            </select>
          </label>
          <label className="export-palette-field">
            <span>Image quality</span>
            <input
              type="number"
              aria-label="Image quality"
              disabled={!toggles.image}
              min={1}
              max={100}
              value={numericValue("quality", values.image.quality)}
              onPointerDown={fence}
              onChange={onNumericChange("quality", 1, 100, (value) =>
                updateImage({ quality: value }),
              )}
              onBlur={onNumericBlur("quality")}
            />
          </label>
        </div>

        <div className="export-palette-group">
          <label className="export-palette-toggle">
            <input
              type="checkbox"
              aria-label="compress audio"
              checked={toggles.audio}
              onPointerDown={fence}
              onChange={() => toggleKind("audio")}
            />
            <span>compress audio</span>
          </label>
          <label className="export-palette-field">
            <span>Audio codec</span>
            <select
              aria-label="Audio codec"
              disabled={!toggles.audio}
              value={values.audio.codec}
              onPointerDown={fence}
              onChange={(event) =>
                updateAudio({ codec: event.currentTarget.value as AudioPacking["codec"] })
              }
            >
              <option value="aac">aac</option>
              <option value="opus">opus</option>
            </select>
          </label>
          <label className="export-palette-field">
            <span>Audio bitrate</span>
            <input
              type="number"
              aria-label="Audio bitrate"
              disabled={!toggles.audio}
              min={32}
              max={320}
              value={numericValue("bitrate", values.audio.bitrate)}
              onPointerDown={fence}
              onChange={onNumericChange("bitrate", 32, 320, (value) =>
                updateAudio({ bitrate: value }),
              )}
              onBlur={onNumericBlur("bitrate")}
            />
          </label>
        </div>

        <div className="export-palette-group">
          <label className="export-palette-toggle">
            <input
              type="checkbox"
              aria-label="compress video"
              checked={toggles.video}
              onPointerDown={fence}
              onChange={() => toggleKind("video")}
            />
            <span>compress video</span>
          </label>
          <label className="export-palette-field">
            <span>Video codec</span>
            <select
              aria-label="Video codec"
              disabled={!toggles.video}
              value={values.video.codec}
              onPointerDown={fence}
              onChange={(event) =>
                updateVideo({ codec: event.currentTarget.value as VideoPacking["codec"] })
              }
            >
              <option value="h264">h264</option>
              <option value="vp9">vp9</option>
            </select>
          </label>
          <label className="export-palette-field">
            <span>Video CRF</span>
            <input
              type="number"
              aria-label="Video CRF"
              disabled={!toggles.video}
              min={0}
              max={51}
              value={numericValue("crf", values.video.crf)}
              onPointerDown={fence}
              onChange={onNumericChange("crf", 0, 51, (value) => updateVideo({ crf: value }))}
              onBlur={onNumericBlur("crf")}
            />
          </label>
          <label className="export-palette-field">
            <span>Video max height</span>
            <input
              type="number"
              aria-label="Video max height"
              disabled={!toggles.video}
              min={144}
              max={2160}
              value={numericValue("maxHeight", values.video.maxHeight)}
              onPointerDown={fence}
              onChange={onNumericChange("maxHeight", 144, 2160, (value) =>
                updateVideo({ maxHeight: value }),
              )}
              onBlur={onNumericBlur("maxHeight")}
            />
          </label>
        </div>
      </div>

      {items.length > 0 ? (
        <div className="export-palette-rows" aria-label="Packed assets">
          {items.map((item) => (
            <div key={item.file} className="export-palette-row">
              {!toolsAvailable ? (
                // A toolless bench fails each spawn; show the master weight and a
                // single bench note rather than the per-file ENOENT.
                <span className="export-palette-cell">
                  {item.file} · {formatBytes(item.masterBytes)} → bench unavailable
                </span>
              ) : item.error ? (
                <span className="export-palette-cell">
                  {item.file} · {item.error}
                </span>
              ) : (
                <span className="export-palette-cell">
                  {item.file} · {formatBytes(item.masterBytes)} →{" "}
                  {item.packedBytes !== undefined ? formatBytes(item.packedBytes) : "—"}
                </span>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="export-palette-empty">
          no compressible assets in decks/{selectedDeckId}/assets
        </p>
      )}
      {!toolsAvailable ? (
        <p className="export-palette-unavailable">bench tools unavailable (ffmpeg, cwebp)</p>
      ) : null}

      <footer className="export-palette-footer">
        {toolsAvailable ? (
          <dl className="export-palette-totals">
            <div className="export-palette-total">
              <dt>master</dt>
              <dd>{formatBytes(masterTotal)}</dd>
            </div>
            <div className="export-palette-total">
              <dt>compressed</dt>
              <dd>{formatBytes(packedTotal)}</dd>
            </div>
            <div className="export-palette-total">
              <dt>shipped ≈</dt>
              <dd>{formatBytes(shippedEstimate)}</dd>
            </div>
          </dl>
        ) : null}
        <button
          type="button"
          className="export-palette-run"
          disabled={!toolsAvailable || isRunning}
          onPointerDown={fence}
          onClick={handleExport}
        >
          Export
        </button>
        {runError ? (
          <p className="export-palette-result export-palette-result-error">{runError}</p>
        ) : null}
      </footer>
    </div>
  );
}
