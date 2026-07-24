import { writeFile } from "node:fs/promises";
import path from "node:path";
import type { Plugin, ViteDevServer } from "vite";
import { isRecord, isValidDeckId, jsonPostEndpoint, resolveDeckDir, type EndpointResult } from "./devEndpointKit";

// NOTE: this endpoint string is also declared in ../persistence/deckWriteBack.ts
// (the browser-safe client wire module). It is not consolidated here: that
// file uses `window` and lives outside this unit's scope (src/build/*,
// exportClient.ts, and wire modules created by this unit) and outside the
// node-only tsconfig.node.json project this plugin file compiles under — a
// value import of it here would pull DOM-only code into a no-DOM project.
// Flagged for a follow-up unit that can touch src/persistence/deckWriteBack.ts.
export const DECK_LAYOUT_ENDPOINT = "/__shuttle/deck-layout";

type LayoutWrite = { file: string; json: string };
type ResolvedWrite = EndpointResult<LayoutWrite>;

/**
 * Validate a write request against the decks root. The server never
 * scaffolds deck folders and never writes outside decks/<id>/.
 */
export function resolveDeckLayoutWrite(
  decksRoot: string,
  deckId: unknown,
  layout: unknown,
): ResolvedWrite {
  if (!isValidDeckId(deckId)) {
    return { error: { status: 400, reason: "invalid deck id" } };
  }

  if (
    !isRecord(layout) ||
    layout.version !== 1 ||
    !Array.isArray(layout.slideRoute) ||
    !layout.slideRoute.every((slideId) => typeof slideId === "string")
  ) {
    return { error: { status: 400, reason: "invalid layout shape" } };
  }

  const deckDir = resolveDeckDir(decksRoot, deckId);

  if (!deckDir) {
    return { error: { status: 404, reason: `unknown deck "${deckId}"` } };
  }

  return {
    file: path.join(deckDir, "deck.layout.json"),
    json: `${JSON.stringify(layout, null, 2)}\n`,
  };
}

/**
 * The dev watcher ignores sidecars so the app's own writes cannot reload a
 * live session; invalidate the whole module graph instead, quietly, so the
 * next load (manual refresh, or the reload an index.ts edit triggers)
 * re-transforms everything and composes one consistent registry.
 *
 * Invalidating only the sidecar and registry modules is not enough: Vite
 * keys module instances by URL including the ?t= cache-buster it stamps on
 * invalidated importees, so re-stamping part of the import graph lets one
 * page load evaluate both a fresh and a stale registry singleton — mixed
 * route orders and an incoherent chain.
 */
export function refreshSidecarModules(server: {
  moduleGraph: Pick<ViteDevServer["moduleGraph"], "invalidateAll">;
}): void {
  server.moduleGraph.invalidateAll();
}

/** Dev-only write-back endpoint for decks/<id>/deck.layout.json sidecars. */
export function deckLayoutDevPlugin(): Plugin {
  return {
    name: "shuttle:deck-layout-write-back",
    apply: "serve",
    configureServer(server) {
      const decksRoot = path.resolve(server.config.root, "decks");

      const postHandler = jsonPostEndpoint<{ deckId?: unknown; layout?: unknown }, LayoutWrite>({
        resolve: (request) => resolveDeckLayoutWrite(decksRoot, request.deckId, request.layout),
        onSuccess: async (resolved) => {
          await writeFile(resolved.file, resolved.json, "utf8");
          refreshSidecarModules(server);
        },
      });

      server.middlewares.use(DECK_LAYOUT_ENDPOINT, (req, res) => {
        if (req.method === "GET") {
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ enabled: true }));
          return;
        }

        postHandler(req, res);
      });
    },
  };
}
