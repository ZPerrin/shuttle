import { useEffect, useRef, useState } from "react";
import "./freight.css";
import { CARGO } from "./cargo";
import { bomTotals, formatRatio, type BomRow } from "./bom";
import { formatBytes } from "./format";
import { useCargoWeights } from "./useCargoWeights";
import {
  bakedExport,
  fetchExportStatus,
  requestTranscode,
  type ExportServiceStatus,
  type TranscodeReport,
} from "./exportService";
import {
  DEFAULT_EXPORT_SETTINGS,
  type AudioPacking,
  type ImagePacking,
  type VideoPacking,
} from "../../../webapp/src/persistence/exportSidecar";

const DECK_ID = "freight";

const IMAGE_CODEC: Record<ImagePacking["codec"], string> = { webp: "WebP", avif: "AVIF" };
const AUDIO_CODEC: Record<AudioPacking["codec"], string> = { aac: "AAC", opus: "Opus" };
const VIDEO_CODEC: Record<VideoPacking["codec"], string> = { h264: "H.264", vp9: "VP9" };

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

const DEV_NOTE =
  "You author in the web app against the full-quality files in decks/freight/assets/. Press E to open the Export Palette: pick what to compress and export this deck as one HTML file. Settings persist to decks/freight/deck.export.json.";
const ARTIFACT_NOTE =
  "This file is the result: each asset was compressed with the settings above and embedded as base64 when the deck was exported.";

/**
 * Slide 01 — the tutorial. In the authoring tool the table shows live
 * source → compressed sizes for the sidecar's settings and the note points at
 * the Export Palette (E); the slide itself edits nothing. In an exported
 * artifact the same table reads as the export's record: baked settings and
 * source sizes, compressed sizes measured from the shipped bytes.
 */
export function DoctrineSlide() {
  const baked = bakedExport();
  const measured = useCargoWeights(CARGO);

  const [status, setStatus] = useState<ExportServiceStatus | null>(null);
  const [report, setReport] = useState<TranscodeReport | null>(null);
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
      // Transcode whenever the service is up: even a toolless bench answers
      // with source sizes, so the table lists rows instead of rendering empty.
      if (next.available) {
        const seq = ++requestSeqRef.current;
        void requestTranscode(DECK_ID, next.settings ?? DEFAULT_EXPORT_SETTINGS).then(
          (nextReport) => {
            if (!cancelled && seq === requestSeqRef.current) {
              setReport(nextReport);
            }
          },
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [baked]);

  const toolsAvailable = report?.toolsAvailable ?? status?.toolsAvailable ?? false;
  const serviceAvailable = status?.available ?? false;
  const settingsView = baked?.settings ?? status?.settings ?? DEFAULT_EXPORT_SETTINGS;

  const rows: BomRow[] = baked
    ? CARGO.map((item) => ({
        file: item.file,
        masterBytes: baked.masterBytes[item.file],
        packedBytes: measured[item.id],
      }))
    : serviceAvailable
      ? (report?.items ?? []).map((item) => ({
          file: item.file,
          masterBytes: item.masterBytes,
          packedBytes: toolsAvailable && !item.error ? item.packedBytes : undefined,
        }))
      : CARGO.map((item) => ({ file: item.file, masterBytes: measured[item.id] }));
  const totals = bomTotals(rows);
  const compressedFallback = !baked && serviceAvailable && !toolsAvailable ? "needs ffmpeg/cwebp" : "—";

  return (
    <div className="freight-slide freight-doctrine">
      <header className="freight-header">
        <span className="freight-eyebrow">Freight · 01 / export</span>
        <strong>Decks export as single, compressed HTML files</strong>
      </header>

      {/* Packing list and note share one flex column (freight.css) so the
          note's actual wrapped height reserves its own room instead of a
          guessed band the BOM table can grow into. */}
      <div className="freight-doctrine-body">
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
                    {row.packedBytes !== undefined ? (
                      <WeightCell bytes={row.packedBytes} />
                    ) : (
                      compressedFallback
                    )}
                  </td>
                  <td className="freight-bom-ratio">{formatRatio(row.masterBytes, row.packedBytes)}</td>
                </tr>
              ))}
            </tbody>
            {rows.length > 0 ? (
              <tfoot>
                <tr>
                  <th scope="row">total</th>
                  <td className="freight-bom-num">
                    {totals.master !== undefined ? formatBytes(totals.master) : "—"}
                  </td>
                  <td className="freight-bom-num freight-bom-packed">
                    {totals.packed !== undefined ? formatBytes(totals.packed) : compressedFallback}
                  </td>
                  <td className="freight-bom-ratio">{formatRatio(totals.master, totals.packed)}</td>
                </tr>
              </tfoot>
            ) : null}
          </table>

          {totals.inlined !== undefined ? (
            <p className="freight-inlined">shipped ≈ {formatBytes(totals.inlined)}</p>
          ) : null}

          {!baked && !serviceAvailable ? (
            <p className="freight-offline">export service unavailable</p>
          ) : null}

          {baked ? (
            <div className="freight-stamp" aria-hidden="true">
              Compressed at export
            </div>
          ) : null}
        </div>

        <p className="freight-note">{baked ? ARTIFACT_NOTE : DEV_NOTE}</p>
      </div>
    </div>
  );
}
