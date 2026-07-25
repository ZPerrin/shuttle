import path from "node:path";
import type { Plugin } from "vite";
import { createInFlightGuard, type EndpointResult, jsonPostEndpoint } from "./devEndpointKit";
import { SCAFFOLD_ENDPOINT } from "../persistence/scaffoldWire";
import {
  executeScaffold,
  resolveScaffoldRequest,
  type ResolvedScaffold,
} from "../scaffold/scaffoldFs";
import { refreshSidecarModules } from "./deckLayoutDevPlugin";

type InFlightGuard = { tryStart: (key: string) => boolean };

/**
 * Validate a scaffold request and claim the in-flight slot for its target
 * deck id (the deck-kind slug, or the slide-kind deckId — either way the
 * `deckId` resolveScaffoldRequest already computed). Two overlapping POSTs
 * for the same deck would otherwise both read pre-append state and both
 * pass existsSync, racing two write loops into the same folder.
 * resolveScaffoldRequest alone can't see a sibling in-flight request, so the
 * guard is claimed here, right after the target id is known — this whole
 * validate-then-claim step is synchronous, which makes it atomic against a
 * second request's resolve call (Node has no other thread to interleave
 * with mid-function).
 */
export function resolveScaffoldWithGuard(
  decksRoot: string,
  guard: InFlightGuard,
  body: unknown,
): EndpointResult<ResolvedScaffold> {
  const resolved = resolveScaffoldRequest(decksRoot, body);
  if ("error" in resolved) return resolved;

  if (!guard.tryStart(resolved.deckId)) {
    return {
      error: { status: 409, reason: `scaffold already in progress for "${resolved.deckId}"` },
    };
  }

  return resolved;
}

/**
 * Dev-only scaffold endpoint: the one place allowed to create decks/<id>/.
 * GET answers the {enabled:true} handshake (same probe contract as the
 * layout endpoint); POST stamps a deck or slide and answers the new ids.
 */
export function deckScaffoldDevPlugin(): Plugin {
  return {
    name: "shuttle:deck-scaffold",
    apply: "serve",
    configureServer(server) {
      const decksRoot = path.resolve(server.config.root, "..", "decks");
      // decks/ sits outside the vite root, so the watcher never sees a deck
      // folder created behind the server's back (the CLI mouth, an agent
      // Write, a git checkout) — the registry's eager glob then serves a
      // stale roster forever. Watching the tree closes that; sidecar writes
      // stay invisible via the config-level watch.ignored globs.
      server.watcher.add(decksRoot);
      // Concurrent POSTs to the same deck must not overlap two write loops
      // into the same folder — same posture as the export-run guard.
      const inFlightScaffolds = createInFlightGuard<string>();

      const postHandler = jsonPostEndpoint<unknown, ResolvedScaffold>({
        resolve: (body) => resolveScaffoldWithGuard(decksRoot, inFlightScaffolds, body),
        onSuccess: async (resolved) => {
          try {
            await executeScaffold(resolved);
            refreshSidecarModules(server);
            return {
              json: { deckId: resolved.deckId, slideId: resolved.slideId, template: resolved.template },
            };
          } finally {
            inFlightScaffolds.finish(resolved.deckId);
          }
        },
      });

      server.middlewares.use(SCAFFOLD_ENDPOINT, (req, res) => {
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
