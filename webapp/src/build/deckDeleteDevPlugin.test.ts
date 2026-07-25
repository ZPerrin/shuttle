// @vitest-environment node
import { EventEmitter } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createInFlightGuard } from "./devEndpointKit";
import { deckDeleteDevPlugin, resolveDeleteWithGuard } from "./deckDeleteDevPlugin";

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

async function waitForEnd(res: FakeRes): Promise<void> {
  for (let i = 0; i < 200 && !res.ended; i++) {
    await flush();
  }
  if (!res.ended) throw new Error("response never ended");
}

type Handler = (req: unknown, res: unknown) => void;

function makeFakeServer(root: string) {
  const routes = new Map<string, Handler>();
  const invalidateAll = vi.fn();
  const server = {
    config: { root },
    middlewares: {
      use: (routePath: string, handler: Handler) => {
        routes.set(routePath, handler);
      },
    },
    moduleGraph: { invalidateAll },
  };
  return { server, routes, invalidateAll };
}

let projRoot: string;
let webappRoot: string;
let decksRoot: string;

beforeEach(() => {
  projRoot = mkdtempSync(path.join(os.tmpdir(), "shuttle-delete-plugin-"));
  webappRoot = path.join(projRoot, "webapp");
  decksRoot = path.join(projRoot, "decks");
  mkdirSync(webappRoot, { recursive: true });
  mkdirSync(decksRoot, { recursive: true });
});

afterEach(() => {
  rmSync(projRoot, { recursive: true, force: true });
});

function seedDeck(id: string, ownership: unknown) {
  const dir = path.join(decksRoot, id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "deck.meta.json"), JSON.stringify({ id, title: id, ownership }));
  writeFileSync(path.join(dir, "index.ts"), "export default {};\n");
}

function mountPlugin() {
  const plugin = deckDeleteDevPlugin();
  const { server, routes, invalidateAll } = makeFakeServer(webappRoot);
  const configureServer = plugin.configureServer as unknown as (s: unknown) => void;
  configureServer(server);
  const handler = routes.get("/__shuttle/delete");
  if (!handler) throw new Error("delete endpoint was not registered");
  return { handler, invalidateAll };
}

describe("deckDeleteDevPlugin", () => {
  it("answers the {enabled:true} handshake on GET", () => {
    const { handler } = mountPlugin();
    const req = new FakeReq("GET");
    const res = new FakeRes();

    handler(req as never, res as never);

    expect(res.headers["content-type"]).toBe("application/json");
    expect(res.body).toBe(JSON.stringify({ enabled: true }));
  });

  it("executes a delete and refreshes the module graph", async () => {
    seedDeck("clockwork", { author: "shuttle", deletion: "protected" });
    seedDeck("field-notes", { author: "user", deletion: "allowed" });
    const { handler, invalidateAll } = mountPlugin();
    const req = new FakeReq("POST", { "content-type": "application/json" });
    const res = new FakeRes();

    handler(req as never, res as never);
    req.send(
      JSON.stringify({
        intent: "execute",
        target: { kind: "deck", deckId: "field-notes" },
      }),
    );
    await waitForEnd(res);

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body ?? "{}")).toMatchObject({ nextAddress: "?" });
    expect(existsSync(path.join(decksRoot, "field-notes"))).toBe(false);
    expect(invalidateAll).toHaveBeenCalledTimes(1);
  });
});

describe("resolveDeleteWithGuard", () => {
  it("claims the in-flight slot only for execute requests", () => {
    seedDeck("clockwork", { author: "shuttle", deletion: "protected" });
    seedDeck("field-notes", { author: "user", deletion: "allowed" });
    const guard = createInFlightGuard<string>();

    const planned = resolveDeleteWithGuard(decksRoot, guard, {
      intent: "plan",
      target: { kind: "deck", deckId: "field-notes" },
    });
    expect("error" in planned).toBe(false);
    expect(guard.isRunning("field-notes")).toBe(false);

    const executing = resolveDeleteWithGuard(decksRoot, guard, {
      intent: "execute",
      target: { kind: "deck", deckId: "field-notes" },
    });
    expect("error" in executing).toBe(false);
    expect(guard.isRunning("field-notes")).toBe(true);

    expect(
      resolveDeleteWithGuard(decksRoot, guard, {
        intent: "execute",
        target: { kind: "deck", deckId: "field-notes" },
      }),
    ).toEqual({
      error: { status: 409, reason: 'delete already in progress for "field-notes"' },
    });
  });
});
