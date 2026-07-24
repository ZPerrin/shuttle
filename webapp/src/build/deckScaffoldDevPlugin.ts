import path from "node:path";
import type { Plugin } from "vite";
import { jsonPostEndpoint } from "./devEndpointKit";
import { SCAFFOLD_ENDPOINT } from "../persistence/scaffoldWire";
import {
  executeScaffold,
  resolveScaffoldRequest,
  type ResolvedScaffold,
} from "../scaffold/scaffoldFs";
import { refreshSidecarModules } from "./deckLayoutDevPlugin";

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

      const postHandler = jsonPostEndpoint<unknown, ResolvedScaffold>({
        resolve: (body) => resolveScaffoldRequest(decksRoot, body),
        onSuccess: async (resolved) => {
          await executeScaffold(resolved);
          refreshSidecarModules(server);
          return {
            json: { deckId: resolved.deckId, slideId: resolved.slideId, template: resolved.template },
          };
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
