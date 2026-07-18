import { useEffect, useRef, useState, type ChangeEvent } from "react";
import "./freight.css";
import { CARGO } from "./cargo";
import { bomTotals, formatRatio, type BomRow } from "./bom";
import { formatBytes } from "./format";
import { stopFreightGesture } from "./interaction";
import { useCargoWeights } from "./useCargoWeights";
import {
  bakedExport,
  fetchExportStatus,
  requestTranscode,
  runExport,
  saveExportSettings,
  type ExportRunResult,
  type ExportServiceStatus,
  type TranscodeReport,
} from "./exportService";
import {
  DEFAULT_EXPORT_SETTINGS,
  type AudioPacking,
  type ExportSettings,
  type ImagePacking,
  type VideoPacking,
} from "../../../src/persistence/exportSidecar";

const DECK_ID = "freight";
const TRANSCODE_DEBOUNCE_MS = 400;

const IMAGE_CODEC: Record<ImagePacking["codec"], string> = { webp: "WebP", avif: "AVIF" };
const AUDIO_CODEC: Record<AudioPacking["codec"], string> = { aac: "AAC", opus: "Opus" };
const VIDEO_CODEC: Record<VideoPacking["codec"], string> = { h264: "H.264", vp9: "VP9" };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function imageSummary(image?: ImagePacking): string {
  return image ? `${IMAGE_CODEC[image.codec]} q${image.quality}` : "pass-through";
}
function audioSummary(audio?: AudioPacking): string {
  return audio ? `${AUDIO_CODEC[audio.codec]} ${audio.bitrate} kbps` : "pass-through";
}
function videoSummary(video?: VideoPacking): string {
  return video ? `${VIDEO_CODEC[video.codec]} CRF ${video.crf} ≤${video.maxHeight}p` : "pass-through";
}

/** A weight cell: the bytes, or a pulsing "measuring…" while it lands. */
function WeightCell({ bytes }: { bytes?: number }) {
  return bytes !== undefined ? (
    <>{formatBytes(bytes)}</>
  ) : (
    <span className="freight-measuring">measuring…</span>
  );
}

const NOTE =
  "You author in the web app against the full-quality files in decks/freight/assets/. Export bundles the deck into one HTML file, compressing each asset with these settings (decks/freight/deck.export.json); embedding as base64 adds about a third on top.";

/**
 * Slide 01 — the packing list. The masters are the committed cargo, and packing
 * happens at export per deck.export.json. In an exported artifact this reads as
 * a settled bill of materials (master → packed, weighed from the shipped
 * bytes). In the authoring tool it is a live control panel over the same
 * settings, wired to the dev export service.
 */
export function DoctrineSlide() {
  const baked = bakedExport();
  const measured = useCargoWeights(CARGO);

  const [status, setStatus] = useState<ExportServiceStatus | null>(null);
  const [settings, setSettings] = useState<ExportSettings>(DEFAULT_EXPORT_SETTINGS);
  const [report, setReport] = useState<TranscodeReport | null>(null);
  const [runResult, setRunResult] = useState<ExportRunResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const debounceRef = useRef<number | null>(null);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    if (baked || typeof fetch !== "function") {
      return;
    }
    let cancelled = false;
    void fetchExportStatus(DECK_ID).then((next) => {
      if (cancelled) {
        return;
      }
      setStatus(next);
      const initial = next.settings ?? DEFAULT_EXPORT_SETTINGS;
      setSettings(initial);
      // Transcode whenever the service is up: even a toolless bench answers with
      // master weights, so the BOM lists rows instead of rendering empty.
      if (next.available) {
        const seq = ++requestSeqRef.current;
        void requestTranscode(DECK_ID, initial).then((nextReport) => {
          if (!cancelled && seq === requestSeqRef.current) {
            setReport(nextReport);
          }
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [baked]);

  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, []);

  function applySettings(next: ExportSettings) {
    setSettings(next);
    void saveExportSettings(DECK_ID, next);
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }
    debounceRef.current = window.setTimeout(() => {
      const seq = ++requestSeqRef.current;
      void requestTranscode(DECK_ID, next).then((nextReport) => {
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
      event.stopPropagation();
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
    if (settings.image) {
      applySettings({ ...settings, image: { ...settings.image, ...patch } });
    }
  }
  function updateAudio(patch: Partial<AudioPacking>) {
    if (settings.audio) {
      applySettings({ ...settings, audio: { ...settings.audio, ...patch } });
    }
  }
  function updateVideo(patch: Partial<VideoPacking>) {
    if (settings.video) {
      applySettings({ ...settings, video: { ...settings.video, ...patch } });
    }
  }

  async function handleExport() {
    setIsRunning(true);
    const result = await runExport(DECK_ID);
    setRunResult(result);
    setIsRunning(false);
  }

  const toolsAvailable = report?.toolsAvailable ?? status?.toolsAvailable ?? false;
  const serviceAvailable = status?.available ?? false;

  return (
    <div className="freight-slide freight-doctrine">
      <header className="freight-header">
        <span className="freight-eyebrow">Freight · 01 / export</span>
        <strong>Decks export as single, compressed HTML files</strong>
      </header>

      {baked ? renderArtifact() : serviceAvailable ? renderDevControls() : renderDevOffline()}

      <p className="freight-note">{NOTE}</p>
    </div>
  );

  function renderArtifact() {
    const settingsView = baked!.settings;
    const rows: BomRow[] = CARGO.map((item) => ({
      file: item.file,
      masterBytes: baked!.masterBytes[item.file],
      packedBytes: measured[item.id],
    }));
    const totals = bomTotals(rows);

    return (
      <div className="freight-packing">
        <div className="freight-settings">
          <span className="freight-setting">image — {imageSummary(settingsView.image)}</span>
          <span className="freight-setting">audio — {audioSummary(settingsView.audio)}</span>
          <span className="freight-setting">video — {videoSummary(settingsView.video)}</span>
        </div>

        <table className="freight-bom">
          <thead>
            <tr>
              <th scope="col">File</th>
              <th scope="col">Source</th>
              <th scope="col">Compressed</th>
              <th scope="col">Ratio</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.file}>
                <td className="freight-bom-file">{row.file}</td>
                <td className="freight-bom-num">
                  <WeightCell bytes={row.masterBytes} />
                </td>
                <td className="freight-bom-num freight-bom-packed">
                  <WeightCell bytes={row.packedBytes} />
                </td>
                <td className="freight-bom-ratio">{formatRatio(row.masterBytes, row.packedBytes)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">total</th>
              <td className="freight-bom-num">
                {totals.master !== undefined ? formatBytes(totals.master) : "—"}
              </td>
              <td className="freight-bom-num freight-bom-packed">
                {totals.packed !== undefined ? formatBytes(totals.packed) : "—"}
              </td>
              <td className="freight-bom-ratio">{formatRatio(totals.master, totals.packed)}</td>
            </tr>
          </tfoot>
        </table>

        {totals.inlined !== undefined ? (
          <p className="freight-inlined">
            as base64 in the HTML ≈ {formatBytes(totals.inlined)} (+33%)
          </p>
        ) : null}

        <div className="freight-stamp" aria-hidden="true">
          Compressed at export
        </div>
      </div>
    );
  }

  function renderDevControls() {
    const items = report?.items ?? [];
    const rows: BomRow[] = items.map((item) => ({
      file: item.file,
      masterBytes: item.masterBytes,
      packedBytes: item.packedBytes,
    }));
    const totals = bomTotals(rows);

    return (
      <div className="freight-packing">
        <div className="freight-controls-panel">
          {settings.image ? (
            <div className="freight-control-group">
              <span className="freight-control-kind">image</span>
              <select
                aria-label="Image codec"
                value={settings.image.codec}
                onPointerDown={stopFreightGesture}
                onChange={(event) => {
                  event.stopPropagation();
                  updateImage({ codec: event.currentTarget.value as ImagePacking["codec"] });
                }}
              >
                <option value="webp">webp</option>
                <option value="avif">avif</option>
              </select>
              <label className="freight-control-field">
                <span>quality</span>
                <input
                  type="number"
                  aria-label="Image quality"
                  min={1}
                  max={100}
                  value={numericValue("quality", settings.image.quality)}
                  onPointerDown={stopFreightGesture}
                  onChange={onNumericChange("quality", 1, 100, (value) =>
                    updateImage({ quality: value }),
                  )}
                  onBlur={onNumericBlur("quality")}
                />
              </label>
            </div>
          ) : null}

          {settings.audio ? (
            <div className="freight-control-group">
              <span className="freight-control-kind">audio</span>
              <select
                aria-label="Audio codec"
                value={settings.audio.codec}
                onPointerDown={stopFreightGesture}
                onChange={(event) => {
                  event.stopPropagation();
                  updateAudio({ codec: event.currentTarget.value as AudioPacking["codec"] });
                }}
              >
                <option value="aac">aac</option>
                <option value="opus">opus</option>
              </select>
              <label className="freight-control-field">
                <span>kbps</span>
                <input
                  type="number"
                  aria-label="Audio bitrate"
                  min={32}
                  max={320}
                  value={numericValue("bitrate", settings.audio.bitrate)}
                  onPointerDown={stopFreightGesture}
                  onChange={onNumericChange("bitrate", 32, 320, (value) =>
                    updateAudio({ bitrate: value }),
                  )}
                  onBlur={onNumericBlur("bitrate")}
                />
              </label>
            </div>
          ) : null}

          {settings.video ? (
            <div className="freight-control-group">
              <span className="freight-control-kind">video</span>
              <select
                aria-label="Video codec"
                value={settings.video.codec}
                onPointerDown={stopFreightGesture}
                onChange={(event) => {
                  event.stopPropagation();
                  updateVideo({ codec: event.currentTarget.value as VideoPacking["codec"] });
                }}
              >
                <option value="h264">h264</option>
                <option value="vp9">vp9</option>
              </select>
              <label className="freight-control-field">
                <span>crf</span>
                <input
                  type="number"
                  aria-label="Video CRF"
                  min={0}
                  max={51}
                  value={numericValue("crf", settings.video.crf)}
                  onPointerDown={stopFreightGesture}
                  onChange={onNumericChange("crf", 0, 51, (value) =>
                    updateVideo({ crf: value }),
                  )}
                  onBlur={onNumericBlur("crf")}
                />
              </label>
              <label className="freight-control-field">
                <span>≤ px</span>
                <input
                  type="number"
                  aria-label="Video max height"
                  min={144}
                  max={2160}
                  value={numericValue("maxHeight", settings.video.maxHeight)}
                  onPointerDown={stopFreightGesture}
                  onChange={onNumericChange("maxHeight", 144, 2160, (value) =>
                    updateVideo({ maxHeight: value }),
                  )}
                  onBlur={onNumericBlur("maxHeight")}
                />
              </label>
            </div>
          ) : null}
        </div>

        <table className="freight-bom">
          <thead>
            <tr>
              <th scope="col">File</th>
              <th scope="col">Source</th>
              <th scope="col">Compressed</th>
              <th scope="col">Ratio</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.file}>
                <td className="freight-bom-file">{item.file}</td>
                <td className="freight-bom-num">{formatBytes(item.masterBytes)}</td>
                <td className="freight-bom-num freight-bom-packed">
                  {!toolsAvailable ? (
                    // A toolless bench fails each spawn; the global note stands in
                    // for the per-file ENOENT so the column reads cleanly.
                    "needs ffmpeg/cwebp"
                  ) : item.error ? (
                    <span className="freight-bom-error">{item.error}</span>
                  ) : (
                    <WeightCell bytes={item.packedBytes} />
                  )}
                </td>
                <td className="freight-bom-ratio">
                  {formatRatio(item.masterBytes, item.packedBytes)}
                </td>
              </tr>
            ))}
          </tbody>
          {items.length > 0 ? (
            <tfoot>
              <tr>
                <th scope="row">total</th>
                <td className="freight-bom-num">
                  {totals.master !== undefined ? formatBytes(totals.master) : "—"}
                </td>
                <td className="freight-bom-num freight-bom-packed">
                  {toolsAvailable
                    ? totals.packed !== undefined
                      ? formatBytes(totals.packed)
                      : "—"
                    : "needs ffmpeg/cwebp"}
                </td>
                <td className="freight-bom-ratio">{formatRatio(totals.master, totals.packed)}</td>
              </tr>
            </tfoot>
          ) : null}
        </table>

        <div className="freight-run">
          {toolsAvailable && totals.inlined !== undefined ? (
            <span className="freight-inlined">
              as base64 in the HTML ≈ {formatBytes(totals.inlined)} (+33%)
            </span>
          ) : (
            <span />
          )}
          <button
            type="button"
            className="freight-button freight-export-button"
            disabled={!toolsAvailable || isRunning}
            onPointerDown={stopFreightGesture}
            onClick={(event) => {
              event.stopPropagation();
              void handleExport();
            }}
          >
            {isRunning ? "Exporting…" : "Export"}
          </button>
          {runResult ? (
            "error" in runResult ? (
              <span className="freight-run-result freight-run-error">{runResult.error}</span>
            ) : (
              <span className="freight-run-result">
                {runResult.artifactPath} · {formatBytes(runResult.artifactBytes)}
              </span>
            )
          ) : null}
        </div>
      </div>
    );
  }

  function renderDevOffline() {
    const rows: BomRow[] = CARGO.map((item) => ({
      file: item.file,
      masterBytes: measured[item.id],
    }));
    const totals = bomTotals(rows);

    return (
      <div className="freight-packing">
        <table className="freight-bom">
          <thead>
            <tr>
              <th scope="col">File</th>
              <th scope="col">Source</th>
              <th scope="col">Compressed</th>
              <th scope="col">Ratio</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.file}>
                <td className="freight-bom-file">{row.file}</td>
                <td className="freight-bom-num">
                  <WeightCell bytes={row.masterBytes} />
                </td>
                <td className="freight-bom-num freight-bom-packed">—</td>
                <td className="freight-bom-ratio">—</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">total</th>
              <td className="freight-bom-num">
                {totals.master !== undefined ? formatBytes(totals.master) : "—"}
              </td>
              <td className="freight-bom-num freight-bom-packed">—</td>
              <td className="freight-bom-ratio">—</td>
            </tr>
          </tfoot>
        </table>

        <p className="freight-offline">export service unavailable</p>
      </div>
    );
  }
}
