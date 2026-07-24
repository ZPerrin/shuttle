import { parseExportSettings, type ExportSettings } from "./exportSidecar";
import {
  EXPORT_RUN_ENDPOINT,
  EXPORT_SETTINGS_ENDPOINT,
  TRANSCODE_ENDPOINT,
  type TranscodeReport,
} from "./exportWire";

export type { TranscodeReport } from "./exportWire";

export type ExportServiceStatus = {
  available: boolean;
  toolsAvailable: boolean;
  settings: ExportSettings | null;
};

/**
 * One shared failure mechanic for every dev-endpoint call in this file: run
 * the whole operation — `fetch`, the `response.ok` check, and any body
 * parsing (`.json()`/`.text()`) — under one try/catch, so a thrown error at
 * ANY point (no dev server, a non-JSON body from an SPA fallback route,
 * malformed JSON) lands on the caller's fallback instead of rejecting past
 * this boundary. Each exported function still returns its own public shape
 * (an availability record, a boolean, a nullable report, or an error union)
 * — those shapes stay as callers already depend on them — but the
 * try/catch-and-map ceremony itself is written once instead of once per
 * function.
 */
async function safely<T>(run: () => Promise<T>, onFailure: T | ((error: unknown) => T)): Promise<T> {
  try {
    return await run();
  } catch (error) {
    return typeof onFailure === "function" ? (onFailure as (error: unknown) => T)(error) : onFailure;
  }
}

function postJsonInit(body: unknown): RequestInit {
  return {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

const UNAVAILABLE_STATUS: ExportServiceStatus = { available: false, toolsAvailable: false, settings: null };

export async function fetchExportStatus(deckId: string): Promise<ExportServiceStatus> {
  return safely(async () => {
    const response = await fetch(`${EXPORT_SETTINGS_ENDPOINT}?deck=${encodeURIComponent(deckId)}`);
    if (!response.ok) return UNAVAILABLE_STATUS;

    const body: unknown = await response.json();
    const record = body as { enabled?: unknown; toolsAvailable?: unknown; settings?: unknown };

    return {
      available: record.enabled === true,
      toolsAvailable: record.toolsAvailable === true,
      // Route through the shared parse gate instead of an unvalidated cast —
      // a malformed sidecar on the wire falls back to null like any other
      // invalid settings value.
      settings: parseExportSettings(record.settings ?? null),
    };
  }, UNAVAILABLE_STATUS);
}

export async function saveExportSettings(deckId: string, settings: ExportSettings): Promise<boolean> {
  return safely(async () => {
    const response = await fetch(EXPORT_SETTINGS_ENDPOINT, postJsonInit({ deckId, settings }));
    return response.ok;
  }, false);
}

export async function requestTranscode(deckId: string, settings: ExportSettings): Promise<TranscodeReport | null> {
  return safely(async () => {
    const response = await fetch(TRANSCODE_ENDPOINT, postJsonInit({ deckId, settings }));
    if (!response.ok) return null;
    return (await response.json()) as TranscodeReport;
  }, null);
}

type ExportRunResult = { artifactPath: string; artifactBytes: number } | { error: string };

export async function runExport(deckId: string): Promise<ExportRunResult> {
  return safely(
    async () => {
      const response = await fetch(EXPORT_RUN_ENDPOINT, postJsonInit({ deckId }));
      if (!response.ok) return { error: await response.text() };
      return (await response.json()) as { artifactPath: string; artifactBytes: number };
    },
    (error) => ({ error: String(error) }),
  );
}
