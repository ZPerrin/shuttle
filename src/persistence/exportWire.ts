// src/persistence/exportWire.ts
//
// Browser-safe wire contract for the export subsystem: the dev-server
// endpoint constants plus the request/response shapes, importable by both
// `src/build/deckExportDevPlugin.ts` (the plugin) and
// `src/persistence/exportClient.ts` (the browser client) — the pattern the
// drawing subsystem (`src/drawing/drawingSidecar.ts`) already established.
// Neither of those endpoint constants nor these types may be duplicated
// elsewhere; import them from here.

export const EXPORT_SETTINGS_ENDPOINT = "/__shuttle/export-settings";
export const TRANSCODE_ENDPOINT = "/__shuttle/transcode";
export const EXPORT_RUN_ENDPOINT = "/__shuttle/export-run";

/** One packable asset's weigh-in against the current export settings. */
export type TranscodeItem = {
  file: string;
  kind: string;
  masterBytes: number;
  packedBytes?: number;
  packedFileName?: string;
  error?: string;
};

export type TranscodeReport = { toolsAvailable: boolean; items: TranscodeItem[] };
