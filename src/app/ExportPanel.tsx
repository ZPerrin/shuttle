import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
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
  type ExportRunResult,
  type ExportServiceStatus,
  type TranscodeReport,
} from "../persistence/exportClient";

const TRANSCODE_DEBOUNCE_MS = 400;

/** Weigh a byte count for the panel: bytes under 1 KB, else KB or MB to one decimal. */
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

type ExportPanelProps = {
  deckId: string;
  onDismiss: () => void;
};

export function ExportPanel({ deckId, onDismiss }: ExportPanelProps) {
  const [status, setStatus] = useState<ExportServiceStatus | null>(null);
  const [settings, setSettings] = useState<ExportSettings>(DEFAULT_EXPORT_SETTINGS);
  const [report, setReport] = useState<TranscodeReport | null>(null);
  const [runResult, setRunResult] = useState<ExportRunResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const debounceRef = useRef<number | null>(null);
  const requestSeqRef = useRef(0);

  // Prefer the latest transcode's view of the bench; fall back to the mount probe.
  const toolsAvailable = report?.toolsAvailable ?? status?.toolsAvailable ?? false;

  useEffect(() => {
    if (typeof fetch !== "function") {
      return;
    }

    let cancelled = false;

    void fetchExportStatus(deckId).then((next) => {
      if (cancelled) {
        return;
      }

      setStatus(next);
      const initial = next.settings ?? DEFAULT_EXPORT_SETTINGS;
      setSettings(initial);

      // Transcode whenever the service is up: even a toolless bench answers with
      // master weights, so the rows list masters instead of rendering nothing.
      if (next.available) {
        const seq = ++requestSeqRef.current;
        void requestTranscode(deckId, initial).then((nextReport) => {
          if (!cancelled && seq === requestSeqRef.current) {
            setReport(nextReport);
          }
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [deckId]);

  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, []);

  function applySettings(next: ExportSettings) {
    setSettings(next);
    void saveExportSettings(deckId, next);

    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }

    debounceRef.current = window.setTimeout(() => {
      const seq = ++requestSeqRef.current;
      void requestTranscode(deckId, next).then((nextReport) => {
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

  function updateImage(patch: Partial<ImagePacking>) {
    if (!settings.image) {
      return;
    }

    applySettings({ ...settings, image: { ...settings.image, ...patch } });
  }

  function updateAudio(patch: Partial<AudioPacking>) {
    if (!settings.audio) {
      return;
    }

    applySettings({ ...settings, audio: { ...settings.audio, ...patch } });
  }

  function updateVideo(patch: Partial<VideoPacking>) {
    if (!settings.video) {
      return;
    }

    applySettings({ ...settings, video: { ...settings.video, ...patch } });
  }

  async function handleExport() {
    setIsRunning(true);
    const result = await runExport(deckId);
    setRunResult(result);
    setIsRunning(false);
  }

  // Rows list masters whenever a report has landed; the packed column and totals
  // degrade to a bench-unavailable note when the tools are absent.
  const items = report?.items ?? [];
  const masterTotal = items.reduce((sum, item) => sum + item.masterBytes, 0);
  const packedTotal = items.reduce(
    (sum, item) => sum + (item.packedBytes ?? item.masterBytes),
    0,
  );
  const inlinedEstimate = Math.round((packedTotal * 4) / 3);

  function fence(event: ReactPointerEvent) {
    event.stopPropagation();
  }

  return (
    <div
      id="export-panel"
      className="export-panel"
      role="dialog"
      aria-label="Export deck"
      aria-modal="false"
      onPointerDown={fence}
    >
      <header className="export-panel-heading">
        <div>
          <span>Deck</span>
          <strong>{deckId}</strong>
        </div>
        <button
          type="button"
          className="export-panel-close"
          aria-label="Close export"
          onPointerDown={fence}
          onClick={onDismiss}
        >
          Close
        </button>
      </header>

      <div className="export-panel-controls">
        {settings.image ? (
          <div className="export-panel-group">
            <label className="export-panel-field">
              <span>Image codec</span>
              <select
                aria-label="Image codec"
                value={settings.image.codec}
                onPointerDown={fence}
                onChange={(event) =>
                  updateImage({ codec: event.currentTarget.value as ImagePacking["codec"] })
                }
              >
                <option value="webp">webp</option>
                <option value="avif">avif</option>
              </select>
            </label>
            <label className="export-panel-field">
              <span>Image quality</span>
              <input
                type="number"
                aria-label="Image quality"
                min={1}
                max={100}
                value={numericValue("quality", settings.image.quality)}
                onPointerDown={fence}
                onChange={onNumericChange("quality", 1, 100, (value) =>
                  updateImage({ quality: value }),
                )}
                onBlur={onNumericBlur("quality")}
              />
            </label>
          </div>
        ) : null}

        {settings.audio ? (
          <div className="export-panel-group">
            <label className="export-panel-field">
              <span>Audio codec</span>
              <select
                aria-label="Audio codec"
                value={settings.audio.codec}
                onPointerDown={fence}
                onChange={(event) =>
                  updateAudio({ codec: event.currentTarget.value as AudioPacking["codec"] })
                }
              >
                <option value="aac">aac</option>
                <option value="opus">opus</option>
              </select>
            </label>
            <label className="export-panel-field">
              <span>Audio bitrate</span>
              <input
                type="number"
                aria-label="Audio bitrate"
                min={32}
                max={320}
                value={numericValue("bitrate", settings.audio.bitrate)}
                onPointerDown={fence}
                onChange={onNumericChange("bitrate", 32, 320, (value) =>
                  updateAudio({ bitrate: value }),
                )}
                onBlur={onNumericBlur("bitrate")}
              />
            </label>
          </div>
        ) : null}

        {settings.video ? (
          <div className="export-panel-group">
            <label className="export-panel-field">
              <span>Video codec</span>
              <select
                aria-label="Video codec"
                value={settings.video.codec}
                onPointerDown={fence}
                onChange={(event) =>
                  updateVideo({ codec: event.currentTarget.value as VideoPacking["codec"] })
                }
              >
                <option value="h264">h264</option>
                <option value="vp9">vp9</option>
              </select>
            </label>
            <label className="export-panel-field">
              <span>Video CRF</span>
              <input
                type="number"
                aria-label="Video CRF"
                min={0}
                max={51}
                value={numericValue("crf", settings.video.crf)}
                onPointerDown={fence}
                onChange={onNumericChange("crf", 0, 51, (value) =>
                  updateVideo({ crf: value }),
                )}
                onBlur={onNumericBlur("crf")}
              />
            </label>
            <label className="export-panel-field">
              <span>Video max height</span>
              <input
                type="number"
                aria-label="Video max height"
                min={144}
                max={2160}
                value={numericValue("maxHeight", settings.video.maxHeight)}
                onPointerDown={fence}
                onChange={onNumericChange("maxHeight", 144, 2160, (value) =>
                  updateVideo({ maxHeight: value }),
                )}
                onBlur={onNumericBlur("maxHeight")}
              />
            </label>
          </div>
        ) : null}
      </div>

      {items.length > 0 ? (
        <div className="export-panel-rows" aria-label="Packed assets">
          {items.map((item) => (
            <div key={item.file} className="export-panel-row">
              {!toolsAvailable ? (
                // A toolless bench fails each spawn; show the master weight and a
                // single bench note rather than the per-file ENOENT.
                <span className="export-panel-cell">
                  {item.file} · {formatBytes(item.masterBytes)} → bench unavailable
                </span>
              ) : item.error ? (
                <span className="export-panel-cell">
                  {item.file} · {item.error}
                </span>
              ) : (
                <span className="export-panel-cell">
                  {item.file} · {formatBytes(item.masterBytes)} →{" "}
                  {item.packedBytes !== undefined ? formatBytes(item.packedBytes) : "—"}
                </span>
              )}
            </div>
          ))}
        </div>
      ) : null}
      {!toolsAvailable ? (
        <p className="export-panel-unavailable">bench tools unavailable (ffmpeg, cwebp)</p>
      ) : null}

      <footer className="export-panel-footer">
        {toolsAvailable ? (
          <dl className="export-panel-totals">
            <div className="export-panel-total">
              <dt>master</dt>
              <dd>{formatBytes(masterTotal)}</dd>
            </div>
            <div className="export-panel-total">
              <dt>packed</dt>
              <dd>{formatBytes(packedTotal)}</dd>
            </div>
            <div className="export-panel-total">
              <dt>inlined ≈</dt>
              <dd>{formatBytes(inlinedEstimate)}</dd>
            </div>
          </dl>
        ) : null}
        <button
          type="button"
          className="export-panel-run"
          disabled={!toolsAvailable || isRunning}
          onPointerDown={fence}
          onClick={handleExport}
        >
          Export
        </button>
        {runResult ? (
          "error" in runResult ? (
            <p className="export-panel-result export-panel-result-error">{runResult.error}</p>
          ) : (
            <p className="export-panel-result">
              {runResult.artifactPath} · {formatBytes(runResult.artifactBytes)}
            </p>
          )
        ) : null}
      </footer>
    </div>
  );
}
