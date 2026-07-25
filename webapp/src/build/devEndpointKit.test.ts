// @vitest-environment node
import { EventEmitter } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createInFlightGuard,
  isValidDeckId,
  jsonPostEndpoint,
  readJsonBody,
  resolveDeckDir,
} from "./devEndpointKit";

class FakeReq extends EventEmitter {
  method: string;
  headers: Record<string, string | undefined>;
  destroyed = false;
  /** Shared with the paired FakeRes so tests can assert event ordering. */
  order: string[];

  constructor(method: string, headers: Record<string, string | undefined> = {}, order: string[] = []) {
    super();
    this.method = method;
    this.headers = headers;
    this.order = order;
  }

  destroy(): void {
    this.destroyed = true;
    this.order.push("destroy");
  }

  send(body: string, chunkSize = body.length): void {
    for (let i = 0; i < body.length; i += chunkSize) {
      this.emit("data", Buffer.from(body.slice(i, i + chunkSize)));
    }
    this.emit("end");
  }
}

class FakeRes extends EventEmitter {
  statusCode = 200;
  headers: Record<string, string> = {};
  body: string | undefined = undefined;
  ended = false;
  /** Shared with the paired FakeReq so tests can assert event ordering. */
  order: string[];

  constructor(order: string[] = []) {
    super();
    this.order = order;
  }

  setHeader(name: string, value: string): void {
    this.headers[name] = value;
  }

  end(chunk?: string): void {
    this.body = chunk;
    this.ended = true;
    this.order.push("end");
    // Real Node flushes "finish" asynchronously; emitting on a later tick
    // (rather than synchronously, inline with `end()`) is what makes this a
    // real test of ordering — a handler that destroyed the request
    // eagerly instead of from a "finish" listener would still "pass" a
    // same-tick assertion.
    queueMicrotask(() => this.emit("finish"));
  }
}

function makeRes(order: string[] = []) {
  return new FakeRes(order);
}

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("isValidDeckId", () => {
  it("accepts lowercase slugs", () => {
    expect(isValidDeckId("freight")).toBe(true);
    expect(isValidDeckId("freight-2")).toBe(true);
  });

  it("rejects traversal, uppercase, and non-string ids", () => {
    expect(isValidDeckId("../evil")).toBe(false);
    expect(isValidDeckId("Demo!")).toBe(false);
    expect(isValidDeckId(42)).toBe(false);
    expect(isValidDeckId(undefined)).toBe(false);
  });
});

describe("resolveDeckDir", () => {
  let decksRoot: string;

  beforeAll(() => {
    decksRoot = mkdtempSync(path.join(os.tmpdir(), "shuttle-kit-decks-"));
    mkdirSync(path.join(decksRoot, "demo"), { recursive: true });
    writeFileSync(path.join(decksRoot, "demo", "deck.meta.json"), "{}");
  });

  afterAll(() => {
    rmSync(decksRoot, { recursive: true, force: true });
  });

  it("resolves a registered deck (never scaffolds)", () => {
    expect(resolveDeckDir(decksRoot, "demo")).toBe(path.join(decksRoot, "demo"));
  });

  it("returns null for a folder without deck.meta.json", () => {
    expect(resolveDeckDir(decksRoot, "ghost")).toBeNull();
  });
});

describe("readJsonBody", () => {
  it("accumulates chunks under the cap", async () => {
    const req = new FakeReq("POST");
    const promise = readJsonBody(req as never, { maxBytes: 100 });
    req.send('{"ok":true}');
    const result = await promise;
    expect(result).toEqual({ body: '{"ok":true}' });
  });

  it("rejects a body exceeding the byte cap without destroying the connection itself", async () => {
    // readJsonBody only reports the overflow; it must leave the connection
    // alive so its caller (jsonPostEndpoint) can still write the 413
    // response. Destroying here first would reset the connection instead of
    // answering it — see the ordering test below.
    const req = new FakeReq("POST");
    const promise = readJsonBody(req as never, { maxBytes: 8 });
    req.send("x".repeat(64), 4);
    const result = await promise;
    expect(result).toEqual({
      error: { status: 413, reason: "request body exceeds 8 byte cap" },
    });
    expect(req.destroyed).toBe(false);
  });
});

describe("jsonPostEndpoint", () => {
  it("405s a non-POST method", () => {
    const handler = jsonPostEndpoint({
      resolve: () => ({ value: 1 }),
      onSuccess: () => undefined,
    });
    const req = new FakeReq("GET");
    const res = makeRes();

    handler(req as never, res as never);

    expect(res.statusCode).toBe(405);
    expect(res.ended).toBe(true);
  });

  it("passes when Origin matches the request's own Host", async () => {
    const handler = jsonPostEndpoint({
      resolve: () => ({ value: 1 }),
      onSuccess: () => undefined,
    });
    const req = new FakeReq("POST", {
      "content-type": "application/json",
      host: "localhost:5173",
      origin: "http://localhost:5173",
    });
    const res = makeRes();

    handler(req as never, res as never);
    req.send("{}");
    await flush();

    expect(res.statusCode).toBe(204);
  });

  it("403s a mismatched Origin (the O10 cross-origin guard)", async () => {
    const handler = jsonPostEndpoint({
      resolve: () => ({ value: 1 }),
      onSuccess: () => undefined,
    });
    const req = new FakeReq("POST", {
      "content-type": "application/json",
      host: "localhost:5173",
      origin: "http://evil.example",
    });
    const res = makeRes();

    handler(req as never, res as never);
    req.send("{}");
    await flush();

    expect(res.statusCode).toBe(403);
    expect(res.body).toBe("cross-origin request refused");
  });

  it("403s a rebinding request whose Origin and Host agree on a non-loopback name", async () => {
    // A DNS-rebinding page rebound to 127.0.0.1 sends a request the browser
    // considers same-origin, so Origin and Host match each other — host
    // agreement alone would wave it through. Only loopback names may write.
    const handler = jsonPostEndpoint({
      resolve: () => ({ value: 1 }),
      onSuccess: () => undefined,
    });
    const req = new FakeReq("POST", {
      "content-type": "application/json",
      host: "evil.example:5173",
      origin: "http://evil.example:5173",
    });
    const res = makeRes();

    handler(req as never, res as never);
    req.send("{}");
    await flush();

    expect(res.statusCode).toBe(403);
    expect(res.body).toBe("cross-origin request refused");
  });

  it("passes when Origin is absent (curl, `npm run new`, agents)", async () => {
    const handler = jsonPostEndpoint({
      resolve: () => ({ value: 1 }),
      onSuccess: () => undefined,
    });
    const req = new FakeReq("POST", {
      "content-type": "application/json",
      host: "localhost:5173",
    });
    const res = makeRes();

    handler(req as never, res as never);
    req.send("{}");
    await flush();

    expect(res.statusCode).toBe(204);
  });

  it("415s a POST without a JSON content-type (the CSRF guard)", () => {
    const handler = jsonPostEndpoint({
      resolve: () => ({ value: 1 }),
      onSuccess: () => undefined,
    });
    const req = new FakeReq("POST", { "content-type": "text/plain" });
    const res = makeRes();

    handler(req as never, res as never);

    expect(res.statusCode).toBe(415);
    expect(res.body).toBe("expected application/json");
  });

  it("400s malformed JSON", async () => {
    const handler = jsonPostEndpoint({
      resolve: () => ({ value: 1 }),
      onSuccess: () => undefined,
    });
    const req = new FakeReq("POST", { "content-type": "application/json" });
    const res = makeRes();

    handler(req as never, res as never);
    req.send("not json");
    await flush();

    expect(res.statusCode).toBe(400);
    expect(res.body).toBe("malformed JSON body");
  });

  it("413s a body over the configured cap before it ever reaches resolve", async () => {
    let resolveCalled = false;
    const handler = jsonPostEndpoint({
      maxBytes: 8,
      resolve: () => {
        resolveCalled = true;
        return { value: 1 };
      },
      onSuccess: () => undefined,
    });
    const req = new FakeReq("POST", { "content-type": "application/json" });
    const res = makeRes();

    handler(req as never, res as never);
    req.send("x".repeat(64), 4);
    await flush();

    expect(res.statusCode).toBe(413);
    expect(res.body).toBe("request body exceeds 8 byte cap");
    expect(resolveCalled).toBe(false);
  });

  it("writes and flushes the 413 response before destroying the connection", async () => {
    // A real client must see the 413 status/body, not a bare connection
    // reset — the response has to be written (and "finish") before the
    // socket is torn down.
    const order: string[] = [];
    const handler = jsonPostEndpoint({
      maxBytes: 8,
      resolve: () => ({ value: 1 }),
      onSuccess: () => undefined,
    });
    const req = new FakeReq("POST", { "content-type": "application/json" }, order);
    const res = makeRes(order);

    handler(req as never, res as never);
    req.send("x".repeat(64), 4);
    await flush();

    expect(res.statusCode).toBe(413);
    expect(res.ended).toBe(true);
    expect(req.destroyed).toBe(true);
    expect(order).toEqual(["end", "destroy"]);
  });

  it("passes an { error } from resolve straight through as the response", async () => {
    const handler = jsonPostEndpoint({
      resolve: () => ({ error: { status: 404, reason: 'unknown deck "ghost"' } }),
      onSuccess: () => undefined,
    });
    const req = new FakeReq("POST", { "content-type": "application/json" });
    const res = makeRes();

    handler(req as never, res as never);
    req.send("{}");
    await flush();

    expect(res.statusCode).toBe(404);
    expect(res.body).toBe('unknown deck "ghost"');
  });

  it("defaults to 204 when onSuccess returns nothing", async () => {
    const handler = jsonPostEndpoint({
      resolve: () => ({ value: 1 }),
      onSuccess: () => undefined,
    });
    const req = new FakeReq("POST", { "content-type": "application/json" });
    const res = makeRes();

    handler(req as never, res as never);
    req.send("{}");
    await flush();

    expect(res.statusCode).toBe(204);
    expect(res.body).toBeUndefined();
  });

  it("serializes a { json } response with a content-type header", async () => {
    const handler = jsonPostEndpoint({
      resolve: () => ({ value: 1 }),
      onSuccess: (resolved) => ({ json: { doubled: resolved.value * 2 } }),
    });
    const req = new FakeReq("POST", { "content-type": "application/json" });
    const res = makeRes();

    handler(req as never, res as never);
    req.send("{}");
    await flush();

    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toBe("application/json");
    expect(res.body).toBe(JSON.stringify({ doubled: 2 }));
  });

  it("500s with String(error) when resolve throws", async () => {
    const handler = jsonPostEndpoint({
      resolve: () => {
        throw new Error("boom");
      },
      onSuccess: () => undefined,
    });
    const req = new FakeReq("POST", { "content-type": "application/json" });
    const res = makeRes();

    handler(req as never, res as never);
    req.send("{}");
    await flush();

    expect(res.statusCode).toBe(500);
    expect(res.body).toBe(String(new Error("boom")));
  });

  it("500s with String(error) when onSuccess throws (e.g. a failed write)", async () => {
    const handler = jsonPostEndpoint({
      resolve: () => ({ value: 1 }),
      onSuccess: () => {
        throw new Error("disk full");
      },
    });
    const req = new FakeReq("POST", { "content-type": "application/json" });
    const res = makeRes();

    handler(req as never, res as never);
    req.send("{}");
    await flush();

    expect(res.statusCode).toBe(500);
    expect(res.body).toBe(String(new Error("disk full")));
  });
});

describe("createInFlightGuard", () => {
  it("refuses a second start for a key already running, and allows it again after finish", () => {
    const guard = createInFlightGuard<string>();

    expect(guard.tryStart("demo")).toBe(true);
    expect(guard.isRunning("demo")).toBe(true);
    expect(guard.tryStart("demo")).toBe(false);
    // A different key is unaffected.
    expect(guard.tryStart("other")).toBe(true);

    guard.finish("demo");

    expect(guard.isRunning("demo")).toBe(false);
    expect(guard.tryStart("demo")).toBe(true);
  });
});
