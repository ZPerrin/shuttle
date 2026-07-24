import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, readdir, stat, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import type { Plugin } from "vite";
import { deckArtifactPath } from "../decks/deckArtifactPaths";
import { parseExportSettings, type ExportSettings } from "../persistence/exportSidecar";
import {
  EXPORT_RUN_ENDPOINT,
  EXPORT_SETTINGS_ENDPOINT,
  TRANSCODE_ENDPOINT,
  type TranscodeItem,
} from "../persistence/exportWire";
import {
  createInFlightGuard,
  isValidDeckId,
  jsonPostEndpoint,
  resolveDeckDir,
  type EndpointResponse,
  type EndpointResult,
} from "./devEndpointKit";
import { assetKind, ensurePacked, toolsAvailable, TRANSCODE_CACHE_DIR, type ToolRunner } from "./transcode";

export { EXPORT_RUN_ENDPOINT, EXPORT_SETTINGS_ENDPOINT, TRANSCODE_ENDPOINT, type TranscodeItem };

type SettingsWrite = { file: string; json: string; settings: ExportSettings };
type ResolvedSettingsWrite = EndpointResult<SettingsWrite>;

/**
 * Validate a settings write against the decks root. Same posture as the
 * layout sidecar: the server never scaffolds deck folders and never writes
 * outside decks/<id>/.
 */
export function resolveExportSettingsWrite(
  decksRoot: string,
  deckId: unknown,
  settings: unknown,
): ResolvedSettingsWrite {
  if (!isValidDeckId(deckId)) {
    return { error: { status: 400, reason: "invalid deck id" } };
  }

  const parsed = parseExportSettings(settings);
  if (!parsed) {
    return { error: { status: 400, reason: "invalid export settings" } };
  }

  const deckDir = resolveDeckDir(decksRoot, deckId);

  if (!deckDir) {
    return { error: { status: 404, reason: `unknown deck "${deckId}"` } };
  }

  return {
    file: path.join(deckDir, "deck.export.json"),
    json: `${JSON.stringify(parsed, null, 2)}\n`,
    settings: parsed,
  };
}

type TranscodeRequest = { assetsDir: string; settings: ExportSettings };
type ResolvedTranscodeRequest = EndpointResult<TranscodeRequest>;

/** Validate a transcode request; the assets dir must already exist (never scaffolded). */
export function resolveTranscodeRequest(
  decksRoot: string,
  deckId: unknown,
  settings: unknown,
): ResolvedTranscodeRequest {
  if (!isValidDeckId(deckId)) {
    return { error: { status: 400, reason: "invalid deck id" } };
  }

  const parsed = parseExportSettings(settings);
  if (!parsed) {
    return { error: { status: 400, reason: "invalid export settings" } };
  }

  const deckDir = resolveDeckDir(decksRoot, deckId);
  const assetsDir = deckDir ? path.join(deckDir, "assets") : null;

  if (!deckDir || !assetsDir || !existsSync(assetsDir)) {
    return { error: { status: 404, reason: `no assets for deck "${deckId}"` } };
  }

  return { assetsDir, settings: parsed };
}

/**
 * Weigh every packable asset in a deck's assets dir against the given
 * settings. Per-asset tool failures land as an item with `error`; they never
 * fail the batch.
 */
export async function transcodeDeckAssets(
  assetsDir: string,
  settings: ExportSettings,
  options: { cacheDir: string; runner?: ToolRunner },
): Promise<TranscodeItem[]> {
  const files = (await readdir(assetsDir)).filter((file) => assetKind(file) !== "other").sort();

  const items: TranscodeItem[] = [];

  for (const file of files) {
    const masterPath = path.join(assetsDir, file);
    const kind = assetKind(file);
    const result = await ensurePacked(masterPath, settings, options);

    if ("error" in result) {
      const master = await stat(masterPath);
      items.push({ file, kind, masterBytes: master.size, error: result.error });
    } else {
      items.push({
        file,
        kind,
        masterBytes: result.masterBytes,
        packedBytes: result.packedBytes,
        packedFileName: result.packedFileName,
      });
    }
  }

  return items;
}

async function readDeckExportSettings(
  decksRoot: string,
  deckId: string | null,
): Promise<ExportSettings | null> {
  if (!isValidDeckId(deckId)) return null;

  try {
    const raw = await readFile(path.join(decksRoot, deckId, "deck.export.json"), "utf8");
    return parseExportSettings(JSON.parse(raw));
  } catch {
    return null;
  }
}

type ExportRunResolved = { deckId: string };
type InFlightGuard = { tryStart: (key: string) => boolean };

/**
 * Validate an export-run request and claim the in-flight slot for its deck.
 * Same never-scaffold posture as the other resolvers, plus a concurrency
 * gate: two POSTs for the same deck must not overlap two `vite build`s into
 * the same outDir, so a deck already running answers 409 instead of racing.
 */
export function resolveExportRun(
  decksRoot: string,
  guard: InFlightGuard,
  deckId: unknown,
): EndpointResult<ExportRunResolved> {
  if (!isValidDeckId(deckId)) {
    return { error: { status: 400, reason: "invalid deck id" } };
  }

  if (!resolveDeckDir(decksRoot, deckId)) {
    return { error: { status: 404, reason: `unknown deck "${deckId}"` } };
  }

  if (!guard.tryStart(deckId)) {
    return { error: { status: 409, reason: `export already running for deck "${deckId}"` } };
  }

  return { deckId };
}

/** Dev-only endpoints for export settings write-back, cached transcode weigh-ins, and export runs. */
export function deckExportDevPlugin(): Plugin {
  return {
    name: "shuttle:deck-export-dev-service",
    apply: "serve",
    configureServer(server) {
      const decksRoot = path.resolve(server.config.root, "..", "decks");
      const cacheDir = path.resolve(server.config.root, TRANSCODE_CACHE_DIR);
      const toolsAvailablePromise = toolsAvailable();
      // Concurrent POSTs to the same deck must not overlap two `vite build`s
      // into the same outDir.
      const inFlightExports = createInFlightGuard<string>();

      const settingsPostHandler = jsonPostEndpoint<{ deckId?: unknown; settings?: unknown }, SettingsWrite>({
        resolve: (request) => resolveExportSettingsWrite(decksRoot, request.deckId, request.settings),
        onSuccess: async (resolved) => {
          await writeFile(resolved.file, resolved.json, "utf8");
          // Unlike the layout sidecar, export settings are not imported by
          // app modules, so there is no module graph to invalidate.
        },
      });

      server.middlewares.use(EXPORT_SETTINGS_ENDPOINT, (req: IncomingMessage, res: ServerResponse) => {
        if (req.method === "GET") {
          void (async () => {
            const url = new URL(req.url ?? "", "http://localhost");
            const deckId = url.searchParams.get("deck");
            const [settings, available] = await Promise.all([
              readDeckExportSettings(decksRoot, deckId),
              toolsAvailablePromise,
            ]);
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ enabled: true, toolsAvailable: available, settings }));
          })();
          return;
        }

        settingsPostHandler(req, res);
      });

      const transcodePostHandler = jsonPostEndpoint<{ deckId?: unknown; settings?: unknown }, TranscodeRequest>({
        resolve: (request) => resolveTranscodeRequest(decksRoot, request.deckId, request.settings),
        onSuccess: async (resolved) => {
          const [items, available] = await Promise.all([
            transcodeDeckAssets(resolved.assetsDir, resolved.settings, { cacheDir }),
            toolsAvailablePromise,
          ]);

          return { json: { toolsAvailable: available, items } };
        },
      });

      server.middlewares.use(TRANSCODE_ENDPOINT, transcodePostHandler);

      const exportRunPostHandler = jsonPostEndpoint<{ deckId?: unknown }, ExportRunResolved>({
        resolve: (request) => resolveExportRun(decksRoot, inFlightExports, request.deckId),
        onSuccess: async ({ deckId }) => {
          try {
            return await new Promise<EndpointResponse>((resolve) => {
              const stderrChunks: string[] = [];
              const child = spawn("node", ["scripts/export-deck.mjs", deckId], {
                cwd: server.config.root,
              });

              child.stderr.on("data", (chunk: Buffer) => {
                stderrChunks.push(chunk.toString());
              });

              child.on("error", (error) => {
                resolve({ status: 500, text: String(error) });
              });

              child.on("close", (code) => {
                void (async () => {
                  if (code === 0) {
                    const artifactPath = deckArtifactPath(deckId);

                    try {
                      const stats = await stat(path.resolve(server.config.root, artifactPath));
                      resolve({ json: { artifactPath, artifactBytes: stats.size } });
                    } catch (error) {
                      resolve({ status: 500, text: String(error) });
                    }
                    return;
                  }

                  const lines = stderrChunks.join("").split("\n").filter(Boolean).slice(-20);
                  resolve({ status: 500, text: lines.join("\n") });
                })();
              });
            });
          } finally {
            inFlightExports.finish(deckId);
          }
        },
      });

      server.middlewares.use(EXPORT_RUN_ENDPOINT, exportRunPostHandler);
    },
  };
}
