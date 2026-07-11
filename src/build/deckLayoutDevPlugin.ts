import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import type { Plugin, ViteDevServer } from "vite";

export const DECK_LAYOUT_ENDPOINT = "/__shuttle/deck-layout";

const DECK_ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

type ResolvedWrite =
  | { file: string; json: string }
  | { error: { status: number; reason: string } };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Validate a write request against the decks root. The server never
 * scaffolds deck folders and never writes outside decks/<id>/.
 */
export function resolveDeckLayoutWrite(
  decksRoot: string,
  deckId: unknown,
  layout: unknown,
): ResolvedWrite {
  if (typeof deckId !== "string" || !DECK_ID_PATTERN.test(deckId)) {
    return { error: { status: 400, reason: "invalid deck id" } };
  }

  if (
    !isRecord(layout) ||
    layout.version !== 1 ||
    !Array.isArray(layout.route) ||
    !layout.route.every((sceneId) => typeof sceneId === "string")
  ) {
    return { error: { status: 400, reason: "invalid layout shape" } };
  }

  const deckDir = path.join(decksRoot, deckId);

  if (!existsSync(path.join(deckDir, "deck.meta.json"))) {
    return { error: { status: 404, reason: `unknown deck "${deckId}"` } };
  }

  return {
    file: path.join(deckDir, "deck.layout.json"),
    json: `${JSON.stringify(layout, null, 2)}\n`,
  };
}

/**
 * The dev watcher ignores sidecars so the app's own writes cannot reload a
 * live session; re-transform the affected modules quietly instead so the
 * next load (manual refresh, or the reload an index.ts edit triggers)
 * reads the fresh composition.
 */
function refreshSidecarModules(server: ViteDevServer, deckId: string): void {
  // Match by suffix rather than resolving against config.root: the module
  // graph keys files by realpath, which diverges from the configured root
  // when the project is served through a junction or symlink.
  const suffixes = [`/decks/${deckId}/deck.layout.json`, "/src/decks/registry.ts"];

  for (const [file, modules] of server.moduleGraph.fileToModulesMap) {
    if (suffixes.some((suffix) => file.endsWith(suffix))) {
      for (const mod of modules) {
        server.moduleGraph.invalidateModule(mod);
      }
    }
  }
}

/** Dev-only write-back endpoint for decks/<id>/deck.layout.json sidecars. */
export function deckLayoutDevPlugin(): Plugin {
  return {
    name: "shuttle:deck-layout-write-back",
    apply: "serve",
    configureServer(server) {
      const decksRoot = path.resolve(server.config.root, "decks");

      server.middlewares.use(DECK_LAYOUT_ENDPOINT, (req, res) => {
        if (req.method === "GET") {
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ enabled: true }));
          return;
        }

        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end();
          return;
        }

        if (!req.headers["content-type"]?.includes("application/json")) {
          // Cross-origin pages can fire "simple" POSTs (text/plain) without
          // a CORS preflight; requiring JSON keeps drive-by writes behind
          // the preflight the browser will refuse.
          res.statusCode = 415;
          res.end("expected application/json");
          return;
        }

        let body = "";

        req.on("data", (chunk) => {
          body += chunk;
        });
        req.on("end", () => {
          void (async () => {
            let request: { deckId?: unknown; layout?: unknown };

            try {
              request = JSON.parse(body);
            } catch {
              res.statusCode = 400;
              res.end("malformed JSON body");
              return;
            }

            const resolved = resolveDeckLayoutWrite(decksRoot, request.deckId, request.layout);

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

            refreshSidecarModules(server, String(request.deckId));
            res.statusCode = 204;
            res.end();
          })();
        });
      });
    },
  };
}
