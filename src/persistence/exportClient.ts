import type { ExportSettings } from "./exportSidecar";
import type { TranscodeItem } from "../build/deckExportDevPlugin";

export type ExportServiceStatus = {
  available: boolean;
  toolsAvailable: boolean;
  settings: ExportSettings | null;
};

export async function fetchExportStatus(deckId: string): Promise<ExportServiceStatus> {
  try {
    const response = await fetch(`/__shuttle/export-settings?deck=${encodeURIComponent(deckId)}`);
    if (!response.ok) return { available: false, toolsAvailable: false, settings: null };
    const body: unknown = await response.json();
    const record = body as { enabled?: unknown; toolsAvailable?: unknown; settings?: unknown };
    return {
      available: record.enabled === true,
      toolsAvailable: record.toolsAvailable === true,
      settings: (record.settings ?? null) as ExportSettings | null,
    };
  } catch {
    return { available: false, toolsAvailable: false, settings: null };
  }
}

export async function saveExportSettings(deckId: string, settings: ExportSettings): Promise<boolean> {
  try {
    const response = await fetch("/__shuttle/export-settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deckId, settings }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export type TranscodeReport = { toolsAvailable: boolean; items: TranscodeItem[] };

export async function requestTranscode(deckId: string, settings: ExportSettings): Promise<TranscodeReport | null> {
  try {
    const response = await fetch("/__shuttle/transcode", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deckId, settings }),
    });
    if (!response.ok) return null;
    return (await response.json()) as TranscodeReport;
  } catch {
    return null;
  }
}

export type ExportRunResult = { artifactPath: string; artifactBytes: number } | { error: string };

export async function runExport(deckId: string): Promise<ExportRunResult> {
  try {
    const response = await fetch("/__shuttle/export-run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deckId }),
    });
    if (!response.ok) return { error: await response.text() };
    return (await response.json()) as { artifactPath: string; artifactBytes: number };
  } catch (error) {
    return { error: String(error) };
  }
}
