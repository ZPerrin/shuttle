import path from "node:path";
import type { Plugin } from "vite";
import { DELETE_ENDPOINT } from "../persistence/deleteWire";
import {
  executeDelete,
  resolveDeleteRequest,
  type ResolvedDeleteRequest,
} from "../scaffold/deleteFs";
import { createInFlightGuard, type EndpointResult, jsonPostEndpoint } from "./devEndpointKit";
import { refreshSidecarModules } from "./deckLayoutDevPlugin";

type InFlightGuard = { tryStart: (key: string) => boolean };

export function resolveDeleteWithGuard(
  decksRoot: string,
  guard: InFlightGuard,
  body: unknown,
): EndpointResult<ResolvedDeleteRequest> {
  const resolved = resolveDeleteRequest(decksRoot, body);
  if ("error" in resolved) return resolved;

  if (resolved.intent === "execute" && !guard.tryStart(resolved.lockKey)) {
    return {
      error: { status: 409, reason: `delete already in progress for "${resolved.lockKey}"` },
    };
  }

  return resolved;
}

/** Dev-only endpoint for metadata-gated deck/slide deletion. */
export function deckDeleteDevPlugin(): Plugin {
  return {
    name: "shuttle:deck-delete",
    apply: "serve",
    configureServer(server) {
      const decksRoot = path.resolve(server.config.root, "..", "decks");
      const inFlightDeletes = createInFlightGuard<string>();

      const postHandler = jsonPostEndpoint<unknown, ResolvedDeleteRequest>({
        resolve: (body) => resolveDeleteWithGuard(decksRoot, inFlightDeletes, body),
        onSuccess: async (resolved) => {
          try {
            if (resolved.intent === "plan") {
              return { json: resolved.plan };
            }

            const plan = await executeDelete(resolved);
            refreshSidecarModules(server);
            return { json: plan };
          } finally {
            if (resolved.intent === "execute") {
              inFlightDeletes.finish(resolved.lockKey);
            }
          }
        },
      });

      server.middlewares.use(DELETE_ENDPOINT, (req, res) => {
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
