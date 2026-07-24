// src/build/deckDrawingDevPlugin.ts
import { existsSync, readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import type { Plugin } from "vite";
import { DECK_DRAWING_ENDPOINT, validateDeckDrawing } from "../drawing/drawingSidecar";
import { isValidDeckId, jsonPostEndpoint, resolveDeckDir, type EndpointResult } from "./devEndpointKit";
import { refreshSidecarModules } from "./deckLayoutDevPlugin";

type DrawingWrite = { writes: { file: string; contents: string }[] };
type ResolvedWrite = EndpointResult<DrawingWrite>;

/**
 * Validate a drawing write against the decks root. Same posture as
 * resolveDeckLayoutWrite: never scaffolds deck folders, never writes
 * outside decks/<id>/.
 */
export function resolveDeckDrawingWrite(
  decksRoot: string,
  deckId: unknown,
  drawing: unknown,
  svg: unknown,
): ResolvedWrite {
  if (!isValidDeckId(deckId)) {
    return { error: { status: 400, reason: "invalid deck id" } };
  }

  const drawingReason = validateDeckDrawing(drawing);
  if (drawingReason) {
    return { error: { status: 400, reason: drawingReason } };
  }

  if (typeof svg !== "string" || !svg.trimStart().startsWith("<svg")) {
    return { error: { status: 400, reason: "svg must be <svg> markup" } };
  }

  const deckDir = resolveDeckDir(decksRoot, deckId);
  if (!deckDir) {
    return { error: { status: 404, reason: `unknown deck "${deckId}"` } };
  }

  return {
    writes: [
      {
        file: path.join(deckDir, "deck.drawing.json"),
        contents: `${JSON.stringify(drawing, null, 2)}\n`,
      },
      {
        file: path.join(deckDir, "deck.drawing.svg"),
        contents: svg.endsWith("\n") ? svg : `${svg}\n`,
      },
    ],
  };
}

/** Dev-only read/write endpoint for decks/<id>/deck.drawing.* sidecars. */
export function deckDrawingDevPlugin(): Plugin {
  return {
    name: "shuttle:deck-drawing-write-back",
    apply: "serve",
    configureServer(server) {
      const decksRoot = path.resolve(server.config.root, "..", "decks");

      const postHandler = jsonPostEndpoint<
        { deckId?: unknown; drawing?: unknown; svg?: unknown },
        DrawingWrite
      >({
        resolve: (request) => resolveDeckDrawingWrite(decksRoot, request.deckId, request.drawing, request.svg),
        onSuccess: async (resolved) => {
          for (const write of resolved.writes) {
            await writeFile(write.file, write.contents, "utf8");
          }
          refreshSidecarModules(server);
        },
      });

      server.middlewares.use(DECK_DRAWING_ENDPOINT, (req, res) => {
        if (req.method === "GET") {
          // GET ?deck=<id> → current committed drawing (or null) so the
          // authoring surface always edits the file on disk, not a stale copy.
          const url = new URL(req.url ?? "", "http://localhost");
          const deckId = url.searchParams.get("deck") ?? "";
          res.setHeader("content-type", "application/json");

          if (!isValidDeckId(deckId)) {
            res.end(JSON.stringify({ enabled: true, drawing: null }));
            return;
          }

          const file = path.join(decksRoot, deckId, "deck.drawing.json");
          let drawing: unknown = null;
          let corrupt = false;
          if (existsSync(file)) {
            try {
              drawing = JSON.parse(readFileSync(file, "utf8"));
            } catch {
              corrupt = true;
            }
          }
          if (corrupt) {
            res.statusCode = 500;
            res.end(
              JSON.stringify({
                enabled: true,
                error: "deck.drawing.json is not valid JSON — fix or delete it before authoring",
              }),
            );
            return;
          }
          res.end(JSON.stringify({ enabled: true, drawing }));
          return;
        }

        postHandler(req, res);
      });
    },
  };
}
