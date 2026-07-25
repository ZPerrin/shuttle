// src/build/devEndpointKit.ts
//
// Shared ceremony for shuttle's dev-only `/__shuttle/*` write-back endpoints
// (deck layout, deck drawing, deck export settings/transcode/run). Every
// endpoint in this family does the same dance — method gate, content-type
// CSRF guard, bounded body read, JSON parse, a pure `resolve` step that owns
// the security-relevant checks (deck-id shape, never-scaffold), then a
// `onSuccess` step that performs any write/refresh and shapes the response.
//
// This module is the single home for the security-relevant primitives so
// they cannot drift between plugins: `isValidDeckId` (the deck-id gate),
// `resolveDeckDir` (the never-scaffold invariant), and the content-type
// guard baked into `jsonPostEndpoint`.
import { existsSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";

const DECK_ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

/** The single home of the deck-id shape gate — was declared 4x across src/build. */
export function isValidDeckId(value: unknown): value is string {
  return typeof value === "string" && DECK_ID_PATTERN.test(value);
}

/** Shared narrowing helper — was declared 5x across the codebase. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export type EndpointError = { status: number; reason: string };
export type EndpointResult<T> = T | { error: EndpointError };

export function isEndpointError<T>(
  result: EndpointResult<T>,
): result is { error: EndpointError } {
  return isRecord(result) && "error" in result;
}

/**
 * Single home of the never-scaffold invariant: the dev server reads/writes
 * inside an already-registered deck folder (one with a deck.meta.json) and
 * never creates one. Returns the resolved deck dir, or null when the deck
 * folder is not a registered deck.
 */
export function resolveDeckDir(decksRoot: string, deckId: string): string | null {
  const deckDir = path.join(decksRoot, deckId);
  return existsSync(path.join(deckDir, "deck.meta.json")) ? deckDir : null;
}

const DEFAULT_MAX_BODY_BYTES = 8 * 1024 * 1024; // 8 MiB — generous for a drawing scene + SVG

/**
 * Accumulate a request body with a byte cap — bodies are unbounded today.
 * Exceeding the cap resolves an error and destroys the connection so a
 * hostile/broken client cannot keep streaming into memory.
 */
export function readJsonBody(
  req: IncomingMessage,
  options?: { maxBytes?: number },
): Promise<{ body: string } | { error: EndpointError }> {
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BODY_BYTES;

  return new Promise((resolve) => {
    let body = "";
    let bytes = 0;
    let settled = false;

    req.on("data", (chunk: Buffer) => {
      if (settled) return;
      bytes += chunk.length;
      if (bytes > maxBytes) {
        settled = true;
        // Do not destroy the connection here: the caller still needs the
        // socket alive to write the 413 response. The caller destroys it
        // (after that response is flushed) so a real client sees the 413,
        // not a connection reset. `settled` alone is enough to stop this
        // function from accumulating any further bytes into `body`.
        resolve({ error: { status: 413, reason: `request body exceeds ${maxBytes} byte cap` } });
        return;
      }
      body += chunk;
    });

    req.on("end", () => {
      if (settled) return;
      settled = true;
      resolve({ body });
    });

    req.on("error", () => {
      if (settled) return;
      settled = true;
      resolve({ error: { status: 400, reason: "request stream error" } });
    });
  });
}

function hasJsonContentType(req: IncomingMessage): boolean {
  // Cross-origin pages can fire "simple" POSTs (text/plain) without a CORS
  // preflight; requiring JSON keeps drive-by writes behind the preflight the
  // browser will refuse. This is the endpoint family's CSRF guard.
  return Boolean(req.headers["content-type"]?.includes("application/json"));
}

/**
 * Origin check (O10): browsers always attach `Origin` to a cross-origin POST,
 * so a mismatched Origin means some other page on the machine fired this
 * request, not the dev server's own app surfaces. A request with NO Origin
 * header — curl, `npm run new`, an agent — is not a browser and passes
 * unchanged; this is a same-origin guard, not an allowlist of callers.
 * Compared against `Host` rather than a configured origin so it tracks
 * whatever port the dev server actually bound.
 */
const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

function hasAllowedOrigin(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (origin === undefined) return true;

  const host = req.headers.host;
  if (host === undefined) return false;

  try {
    const url = new URL(origin);
    // Host agreement alone would self-validate a DNS-rebinding request, whose
    // Origin and Host both name the attacker's domain once it resolves to
    // loopback. The dev server is only ever reachable on loopback, so pin the
    // hostname as well. Vite's own host check can't cover this: these
    // middlewares register inside configureServer, ahead of the internal stack.
    return url.host === host && LOOPBACK_HOSTNAMES.has(url.hostname);
  } catch {
    return false;
  }
}

export type EndpointResponse =
  | undefined
  | { status?: number; json: unknown }
  | { status?: number; text: string };

/**
 * The shared ceremony: method gate (POST only, 405 otherwise) -> origin guard
 * (403; a present-but-mismatched `Origin` refuses, absent passes) ->
 * content-type guard (415) -> bounded body read (413) -> JSON parse (400) ->
 * `resolve` (the pure, testable security/validation step; an `{ error }`
 * result short circuits with that status/reason) -> `onSuccess` (writes,
 * module-graph refresh, and the response shape) -> 204 by default.
 *
 * A thrown error from either `resolve` or `onSuccess` (e.g. a failed
 * `writeFile`) answers 500 with `String(error)`, matching every plugin's
 * prior ad hoc try/catch.
 */
export function jsonPostEndpoint<TBody = Record<string, unknown>, TResolved = unknown>(config: {
  maxBytes?: number;
  resolve: (body: TBody) => EndpointResult<TResolved> | Promise<EndpointResult<TResolved>>;
  onSuccess: (
    resolved: TResolved,
    req: IncomingMessage,
    res: ServerResponse,
  ) => EndpointResponse | Promise<EndpointResponse>;
}): (req: IncomingMessage, res: ServerResponse) => void {
  return (req, res) => {
    if (req.method !== "POST") {
      res.statusCode = 405;
      res.end();
      return;
    }

    if (!hasAllowedOrigin(req)) {
      res.statusCode = 403;
      res.end("cross-origin request refused");
      return;
    }

    if (!hasJsonContentType(req)) {
      res.statusCode = 415;
      res.end("expected application/json");
      return;
    }

    void (async () => {
      const bodyResult = await readJsonBody(req, { maxBytes: config.maxBytes });
      if ("error" in bodyResult) {
        // Write and flush the response before touching the connection: a
        // client that overflowed the cap must see the 413, not a bare
        // connection reset. The listener is attached before `end()` so it
        // catches "finish" whether a given http implementation emits it
        // synchronously or on a later tick.
        res.once("finish", () => {
          req.destroy();
        });
        res.statusCode = bodyResult.error.status;
        res.end(bodyResult.error.reason);
        return;
      }

      let parsed: TBody;
      try {
        parsed = JSON.parse(bodyResult.body);
      } catch {
        res.statusCode = 400;
        res.end("malformed JSON body");
        return;
      }

      let resolved: EndpointResult<TResolved>;
      try {
        resolved = await config.resolve(parsed);
      } catch (error) {
        res.statusCode = 500;
        res.end(String(error));
        return;
      }

      if (isEndpointError(resolved)) {
        res.statusCode = resolved.error.status;
        res.end(resolved.error.reason);
        return;
      }

      try {
        const response = await config.onSuccess(resolved, req, res);
        if (!response) {
          res.statusCode = 204;
          res.end();
          return;
        }
        if ("json" in response) {
          res.statusCode = response.status ?? 200;
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify(response.json));
          return;
        }
        res.statusCode = response.status ?? 200;
        res.end(response.text);
      } catch (error) {
        res.statusCode = 500;
        res.end(String(error));
      }
    })();
  };
}

/**
 * A concurrent-POST guard keyed by an arbitrary key (e.g. deck id). Prevents
 * two in-flight requests for the same key from racing — the export-run
 * endpoint uses this so two concurrent POSTs cannot overlap two `vite build`s
 * into the same outDir.
 */
export function createInFlightGuard<K = string>(): {
  tryStart: (key: K) => boolean;
  finish: (key: K) => void;
  isRunning: (key: K) => boolean;
} {
  const inFlight = new Set<K>();

  return {
    tryStart(key: K): boolean {
      if (inFlight.has(key)) return false;
      inFlight.add(key);
      return true;
    },
    finish(key: K): void {
      inFlight.delete(key);
    },
    isRunning(key: K): boolean {
      return inFlight.has(key);
    },
  };
}
