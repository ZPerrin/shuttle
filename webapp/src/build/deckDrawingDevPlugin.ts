// src/build/deckDrawingDevPlugin.ts
import { existsSync, readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import type { Plugin } from "vite";
import { DECK_DRAWING_ENDPOINT, parseDeckDrawing, validateDeckDrawing } from "../drawing/drawingSidecar";
import { isValidDeckId, jsonPostEndpoint, resolveDeckDir, type EndpointResult } from "./devEndpointKit";
import { refreshSidecarModules } from "./deckLayoutDevPlugin";
import { censusSlideIds, listDeckIds } from "./deckScopePlugin";

type DrawingWrite = { writes: { file: string; contents: string }[] };
type ResolvedWrite = EndpointResult<DrawingWrite>;

// Threshold a real (if thin) drawing's viewBox can legitimately fall under in
// ONE axis — a horizontal line or a wide flat strip is short in one
// dimension, never both. Not imported from fitWorld.ts since this build-side
// plugin and the UI's src/slides live in separate tsconfig projects
// (tsconfig.node.json lists this project's files explicitly).
const MIN_WORLD_DIMENSION = 40;

/**
 * Sidecar-shape guard: this is now a backstop, not the primary defense —
 * DrawingSurface.save() already refuses to export an empty scene by element
 * count. The discriminator that survives real drawings: an empty scene's
 * exportToSvg is near-zero in BOTH axes (content bounds collapse to a point,
 * padded by EXPORT_PADDING each side), while a thin real drawing is near-zero
 * in at most one. Require both, so a single flagged axis alone never rejects
 * legitimate content. A missing viewBox isn't flagged here — that reads as
 * "not degenerate", matching this endpoint's prior posture of accepting any
 * string starting `<svg`.
 */
export function hasDegenerateViewBox(svg: string): boolean {
  const match = svg.match(/viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/);
  if (!match) return false;
  const [, width, height] = match;
  return Number(width) < MIN_WORLD_DIMENSION && Number(height) < MIN_WORLD_DIMENSION;
}

/**
 * Every slide id known anywhere in decks/ — the authoring-time gate is
 * global (a binding can name a slide the author hasn't materialized into
 * this deck's own index.ts yet, e.g. drawn before the import is wired), so
 * this is deliberately weaker than the export-time check in
 * deckScopePlugin.ts, which requires the id to resolve within this one
 * deck's own materialized set.
 */
function knownSlideIds(decksRoot: string): Set<string> {
  const entryFiles = listDeckIds(decksRoot).map((id) => path.join(decksRoot, id, "index.ts"));
  return censusSlideIds(decksRoot, entryFiles);
}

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

  const known = knownSlideIds(decksRoot);
  const unresolved = new Set<string>();
  for (const binding of Object.values(parseDeckDrawing(drawing).bindings)) {
    for (const slideId of binding.slideIds) {
      if (!known.has(slideId)) unresolved.add(slideId);
    }
  }
  if (unresolved.size > 0) {
    return {
      error: {
        status: 400,
        reason: `binding references unknown slide id(s): ${[...unresolved].sort().join(", ")}`,
      },
    };
  }

  if (typeof svg !== "string" || !svg.trimStart().startsWith("<svg")) {
    return { error: { status: 400, reason: "svg must be <svg> markup" } };
  }

  if (hasDegenerateViewBox(svg)) {
    return { error: { status: 400, reason: "svg viewBox is degenerate (empty-scene export)" } };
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
