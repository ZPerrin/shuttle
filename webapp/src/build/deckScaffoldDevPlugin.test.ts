// @vitest-environment node
import { EventEmitter } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createInFlightGuard } from "./devEndpointKit";
import { deckScaffoldDevPlugin, resolveScaffoldWithGuard } from "./deckScaffoldDevPlugin";

// Same fake req/res idiom as devEndpointKit.test.ts — a real net socket is
// unnecessary to exercise the middleware handler itself.
class FakeReq extends EventEmitter {
  method: string;
  headers: Record<string, string | undefined>;
  destroyed = false;

  constructor(method: string, headers: Record<string, string | undefined> = {}) {
    super();
    this.method = method;
    this.headers = headers;
  }

  destroy(): void {
    this.destroyed = true;
  }

  send(body: string): void {
    this.emit("data", Buffer.from(body));
    this.emit("end");
  }
}

class FakeRes extends EventEmitter {
  statusCode = 200;
  headers: Record<string, string> = {};
  body: string | undefined;
  ended = false;

  setHeader(name: string, value: string): void {
    this.headers[name] = value;
  }

  end(chunk?: string): void {
    this.body = chunk;
    this.ended = true;
    queueMicrotask(() => this.emit("finish"));
  }
}

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * executeScaffold performs several real, sequential fs-promise writes (each
 * a libuv threadpool round trip), so a single macrotask tick is not always
 * enough for the response to land — poll until FakeRes.end() has actually
 * been called, bounded so a genuine hang still fails fast.
 */
async function waitForEnd(res: FakeRes): Promise<void> {
  for (let i = 0; i < 200 && !res.ended; i++) {
    await flush();
  }
  if (!res.ended) throw new Error("response never ended");
}

type Handler = (req: unknown, res: unknown) => void;

/** Captures the middleware `configureServer` registers, plus the module-graph spy. */
function makeFakeServer(root: string) {
  const routes = new Map<string, Handler>();
  const invalidateAll = vi.fn();
  const watcherAdd = vi.fn();
  const server = {
    config: { root },
    middlewares: {
      use: (routePath: string, handler: Handler) => {
        routes.set(routePath, handler);
      },
    },
    moduleGraph: { invalidateAll },
    watcher: { add: watcherAdd },
  };
  return { server, routes, invalidateAll, watcherAdd };
}

let projRoot: string;
let webappRoot: string;
let decksRoot: string;

beforeEach(() => {
  projRoot = mkdtempSync(path.join(os.tmpdir(), "shuttle-scaffold-plugin-"));
  webappRoot = path.join(projRoot, "webapp");
  decksRoot = path.join(projRoot, "decks");
  mkdirSync(webappRoot, { recursive: true });
  mkdirSync(decksRoot, { recursive: true });
});

afterEach(() => {
  rmSync(projRoot, { recursive: true, force: true });
});

function mountPlugin() {
  const plugin = deckScaffoldDevPlugin();
  const { server, routes, invalidateAll, watcherAdd } = makeFakeServer(webappRoot);
  // configureServer is typed as an object-hook union (plain function or
  // {handler, order}); this plugin always defines it as a plain function.
  const configureServer = plugin.configureServer as unknown as (s: unknown) => void;
  configureServer(server);
  const handler = routes.get("/__shuttle/scaffold");
  if (!handler) throw new Error("scaffold endpoint was not registered");
  return { handler, invalidateAll, watcherAdd };
}

describe("deckScaffoldDevPlugin", () => {
  it("adds the out-of-root decks tree to the dev watcher", () => {
    const { watcherAdd } = mountPlugin();

    expect(watcherAdd).toHaveBeenCalledWith(decksRoot);
  });

  it("answers the {enabled:true} handshake on GET", () => {
    const { handler } = mountPlugin();
    const req = new FakeReq("GET");
    const res = new FakeRes();

    handler(req as never, res as never);

    expect(res.headers["content-type"]).toBe("application/json");
    expect(res.body).toBe(JSON.stringify({ enabled: true }));
  });

  it("405s a non-POST, non-GET method via the shared kit", () => {
    const { handler } = mountPlugin();
    const req = new FakeReq("PUT");
    const res = new FakeRes();

    handler(req as never, res as never);

    expect(res.statusCode).toBe(405);
    expect(res.ended).toBe(true);
  });

  it("wires resolve -> executeScaffold -> refreshSidecarModules for a successful stamp", async () => {
    const { handler, invalidateAll } = mountPlugin();
    const req = new FakeReq("POST", { "content-type": "application/json" });
    const res = new FakeRes();

    handler(req as never, res as never);
    req.send(JSON.stringify({ kind: "deck", name: "Field Notes", template: "blank", brief: "notes" }));
    await waitForEnd(res);

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body ?? "{}")).toEqual({
      deckId: "field-notes",
      slideId: "field-notes-blank",
      template: "blank",
    });

    // executeScaffold actually ran (files landed on disk)...
    const index = readFileSync(path.join(decksRoot, "field-notes", "index.ts"), "utf8");
    expect(index).toContain('"field-notes-blank"');
    // ...and refreshSidecarModules (invalidateAll) fired exactly once after.
    expect(invalidateAll).toHaveBeenCalledTimes(1);
  });

  it("passes a resolve refusal straight through as the response (409 body text)", async () => {
    const { handler } = mountPlugin();
    // Seed the deck the request will collide with.
    const seedReq = new FakeReq("POST", { "content-type": "application/json" });
    const seedRes = new FakeRes();
    handler(seedReq as never, seedRes as never);
    seedReq.send(JSON.stringify({ kind: "deck", name: "Taken", template: "blank" }));
    await waitForEnd(seedRes);
    expect(seedRes.statusCode).toBe(200);

    const req = new FakeReq("POST", { "content-type": "application/json" });
    const res = new FakeRes();
    handler(req as never, res as never);
    req.send(JSON.stringify({ kind: "deck", name: "Taken", template: "blank" }));
    await waitForEnd(res);

    expect(res.statusCode).toBe(409);
    expect(res.body).toBe('deck "taken" already exists');
  });
});

describe("resolveScaffoldWithGuard", () => {
  it("claims the in-flight slot for the resolved deck id and releases nothing on its own", () => {
    const guard = createInFlightGuard<string>();

    const resolved = resolveScaffoldWithGuard(decksRoot, guard, {
      kind: "deck",
      name: "Atlas",
      template: "blank",
    });

    expect("error" in resolved).toBe(false);
    expect(guard.isRunning("atlas")).toBe(true);
  });

  it("409s a second request for the same target deck id while the first is still in flight", () => {
    const guard = createInFlightGuard<string>();

    const first = resolveScaffoldWithGuard(decksRoot, guard, {
      kind: "deck",
      name: "Atlas",
      template: "blank",
    });
    expect("error" in first).toBe(false);

    const second = resolveScaffoldWithGuard(decksRoot, guard, {
      kind: "deck",
      name: "Atlas",
      template: "blank",
    });

    expect(second).toEqual({
      error: { status: 409, reason: 'scaffold already in progress for "atlas"' },
    });
  });

  it("does not claim the guard when resolution itself fails", () => {
    const guard = createInFlightGuard<string>();

    const result = resolveScaffoldWithGuard(decksRoot, guard, { kind: "deck" });

    expect("error" in result).toBe(true);
    expect(guard.isRunning("atlas")).toBe(false);
  });
});
