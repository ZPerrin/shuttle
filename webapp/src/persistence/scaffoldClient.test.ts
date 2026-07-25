import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  initScaffold,
  isScaffoldAvailable,
  requestScaffold,
  resetScaffoldForTests,
  SCAFFOLD_ENDPOINT,
} from "./scaffoldClient";

beforeEach(() => {
  resetScaffoldForTests();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("initScaffold", () => {
  it("connects only on the endpoint's own JSON handshake", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ enabled: true }) })),
    );

    await expect(initScaffold()).resolves.toBe(true);
    expect(isScaffoldAvailable()).toBe(true);
  });

  it("stays off when a static host answers the probe with fallback HTML", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => {
          throw new SyntaxError("not JSON");
        },
      })),
    );

    await expect(initScaffold()).resolves.toBe(false);
    expect(isScaffoldAvailable()).toBe(false);
  });

  it("stays off when the probe fetch throws", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("no dev server");
      }),
    );

    await expect(initScaffold()).resolves.toBe(false);
    expect(isScaffoldAvailable()).toBe(false);
  });
});

describe("requestScaffold", () => {
  it("POSTs the request as JSON and returns the stamped ids", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ deckId: "atlas", slideId: "atlas-blank", template: "blank" }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      requestScaffold({ kind: "deck", name: "Atlas", template: "blank" }),
    ).resolves.toEqual({ deckId: "atlas", slideId: "atlas-blank", template: "blank" });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(SCAFFOLD_ENDPOINT);
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["content-type"]).toBe("application/json");
    expect(JSON.parse(String(init.body))).toEqual({
      kind: "deck",
      name: "Atlas",
      template: "blank",
    });
  });

  it("throws the endpoint's own reason on a refusal", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 409,
        text: async () => "deck already has a drawing",
      })),
    );

    await expect(
      requestScaffold({ kind: "slide", deckId: "d", name: "Map", template: "diagram" }),
    ).rejects.toThrow("deck already has a drawing");
  });

  it("reports the status when a refusal carries no reason body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 500, text: async () => "" })),
    );

    await expect(
      requestScaffold({ kind: "deck", name: "X", template: "blank" }),
    ).rejects.toThrow("scaffold refused (500)");
  });

  it("rejects a malformed success payload", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ deckId: "atlas" }) })),
    );

    await expect(
      requestScaffold({ kind: "deck", name: "Atlas", template: "blank" }),
    ).rejects.toThrow(/malformed scaffold response/);
  });
});
