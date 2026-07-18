import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, readdir, stat, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import type { Plugin } from "vite";
import { parseExportSettings, type ExportSettings } from "../persistence/exportSidecar";
import { assetKind, ensurePacked, toolsAvailable, TRANSCODE_CACHE_DIR, type ToolRunner } from "./transcode";

export const EXPORT_SETTINGS_ENDPOINT = "/__shuttle/export-settings";
export const TRANSCODE_ENDPOINT = "/__shuttle/transcode";
export const EXPORT_RUN_ENDPOINT = "/__shuttle/export-run";

const DECK_ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

function isValidDeckId(deckId: unknown): deckId is string {
  return typeof deckId === "string" && DECK_ID_PATTERN.test(deckId);
}

type ResolvedSettingsWrite =
  | { file: string; json: string; settings: ExportSettings }
  | { error: { status: number; reason: string } };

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

  const deckDir = path.join(decksRoot, deckId);

  if (!existsSync(path.join(deckDir, "deck.meta.json"))) {
    return { error: { status: 404, reason: `unknown deck "${deckId}"` } };
  }

  return {
    file: path.join(deckDir, "deck.export.json"),
    json: `${JSON.stringify(parsed, null, 2)}\n`,
    settings: parsed,
  };
}

type ResolvedTranscodeRequest =
  | { assetsDir: string; settings: ExportSettings }
  | { error: { status: number; reason: string } };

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

  const deckDir = path.join(decksRoot, deckId);
  const assetsDir = path.join(deckDir, "assets");

  if (!existsSync(path.join(deckDir, "deck.meta.json")) || !existsSync(assetsDir)) {
    return { error: { status: 404, reason: `no assets for deck "${deckId}"` } };
  }

  return { assetsDir, settings: parsed };
}

export type TranscodeItem = {
  file: string;
  kind: string;
  masterBytes: number;
  packedBytes?: number;
  packedFileName?: string;
  error?: string;
};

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
  if (!deckId || !DECK_ID_PATTERN.test(deckId)) return null;

  try {
    const raw = await readFile(path.join(decksRoot, deckId, "deck.export.json"), "utf8");
    return parseExportSettings(JSON.parse(raw));
  } catch {
    return null;
  }
}

function hasJsonContentType(req: IncomingMessage): boolean {
  // Cross-origin pages can fire "simple" POSTs (text/plain) without a CORS
  // preflight; requiring JSON keeps drive-by writes behind the preflight the
  // browser will refuse.
  return Boolean(req.headers["content-type"]?.includes("application/json"));
}

function readRequestBody(req: IncomingMessage, onEnd: (body: string) => void): void {
  let body = "";

  req.on("data", (chunk) => {
    body += chunk;
  });
  req.on("end", () => onEnd(body));
}

/** Dev-only endpoints for export settings write-back, cached transcode weigh-ins, and export runs. */
export function deckExportDevPlugin(): Plugin {
  return {
    name: "shuttle:deck-export-dev-service",
    apply: "serve",
    configureServer(server) {
      const decksRoot = path.resolve(server.config.root, "decks");
      const cacheDir = path.resolve(server.config.root, TRANSCODE_CACHE_DIR);
      const toolsAvailablePromise = toolsAvailable();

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

        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end();
          return;
        }

        if (!hasJsonContentType(req)) {
          res.statusCode = 415;
          res.end("expected application/json");
          return;
        }

        readRequestBody(req, (body) => {
          void (async () => {
            let request: { deckId?: unknown; settings?: unknown };

            try {
              request = JSON.parse(body);
            } catch {
              res.statusCode = 400;
              res.end("malformed JSON body");
              return;
            }

            const resolved = resolveExportSettingsWrite(decksRoot, request.deckId, request.settings);

            if ("error" in resolved) {
              res.statusCode = resolved.error.status;
              res.end(resolved.error.reason);
              return;
            }

            try {
              await writeFile(resolved.file, resolved.json, "utf8");
            } catch (error) {
              res.statusCode = 500;
              res.end(String(error));
              return;
            }

            // Unlike the layout sidecar, export settings are not imported by
            // app modules, so there is no module graph to invalidate.
            res.statusCode = 204;
            res.end();
          })();
        });
      });

      server.middlewares.use(TRANSCODE_ENDPOINT, (req: IncomingMessage, res: ServerResponse) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end();
          return;
        }

        if (!hasJsonContentType(req)) {
          res.statusCode = 415;
          res.end("expected application/json");
          return;
        }

        readRequestBody(req, (body) => {
          void (async () => {
            let request: { deckId?: unknown; settings?: unknown };

            try {
              request = JSON.parse(body);
            } catch {
              res.statusCode = 400;
              res.end("malformed JSON body");
              return;
            }

            const resolved = resolveTranscodeRequest(decksRoot, request.deckId, request.settings);

            if ("error" in resolved) {
              res.statusCode = resolved.error.status;
              res.end(resolved.error.reason);
              return;
            }

            const [items, available] = await Promise.all([
              transcodeDeckAssets(resolved.assetsDir, resolved.settings, { cacheDir }),
              toolsAvailablePromise,
            ]);

            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ toolsAvailable: available, items }));
          })();
        });
      });

      server.middlewares.use(EXPORT_RUN_ENDPOINT, (req: IncomingMessage, res: ServerResponse) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end();
          return;
        }

        if (!hasJsonContentType(req)) {
          res.statusCode = 415;
          res.end("expected application/json");
          return;
        }

        readRequestBody(req, (body) => {
          void (async () => {
            let request: { deckId?: unknown };

            try {
              request = JSON.parse(body);
            } catch {
              res.statusCode = 400;
              res.end("malformed JSON body");
              return;
            }

            const deckId = request.deckId;

            if (!isValidDeckId(deckId)) {
              res.statusCode = 400;
              res.end("invalid deck id");
              return;
            }

            if (!existsSync(path.join(decksRoot, deckId, "deck.meta.json"))) {
              res.statusCode = 404;
              res.end(`unknown deck "${deckId}"`);
              return;
            }

            let responded = false;
            const stderrChunks: string[] = [];
            const child = spawn("node", ["scripts/export-deck.mjs", deckId], {
              cwd: server.config.root,
            });

            child.stderr.on("data", (chunk: Buffer) => {
              stderrChunks.push(chunk.toString());
            });

            child.on("error", (error) => {
              if (responded) return;
              responded = true;
              res.statusCode = 500;
              res.end(String(error));
            });

            child.on("close", (code) => {
              if (responded) return;
              responded = true;

              void (async () => {
                if (code === 0) {
                  const artifactPath = `dist/decks/${deckId}/index.html`;

                  try {
                    const stats = await stat(path.resolve(server.config.root, artifactPath));
                    res.setHeader("content-type", "application/json");
                    res.end(JSON.stringify({ artifactPath, artifactBytes: stats.size }));
                  } catch (error) {
                    res.statusCode = 500;
                    res.end(String(error));
                  }
                  return;
                }

                const lines = stderrChunks.join("").split("\n").filter(Boolean).slice(-20);
                res.statusCode = 500;
                res.end(lines.join("\n"));
              })();
            });
          })();
        });
      });
    },
  };
}
