import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DELETE_ENDPOINT,
  executeDelete,
  initDelete,
  isDeleteAvailable,
  requestDeletePlan,
  resetDeleteForTests,
} from "./deleteClient";

const plan = {
  target: { kind: "deck", deckId: "field-notes" },
  title: "Field Notes",
  summary: "Delete user-authored deck.",
  deletePaths: ["field-notes/"],
  writePaths: [],
  warnings: [],
  nextAddress: "?",
};

beforeEach(() => {
  resetDeleteForTests();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("initDelete", () => {
  it("connects only on the endpoint's own JSON handshake", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ enabled: true }) })),
    );

    await expect(initDelete()).resolves.toBe(true);
    expect(isDeleteAvailable()).toBe(true);
  });

  it("stays off when the probe fetch throws", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("no dev server");
      }),
    );

    await expect(initDelete()).resolves.toBe(false);
    expect(isDeleteAvailable()).toBe(false);
  });
});

describe("delete requests", () => {
  it("POSTs a plan request as JSON and returns the plan", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => plan,
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(requestDeletePlan({ kind: "deck", deckId: "field-notes" })).resolves.toEqual(plan);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(DELETE_ENDPOINT);
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["content-type"]).toBe("application/json");
    expect(JSON.parse(String(init.body))).toEqual({
      intent: "plan",
      target: { kind: "deck", deckId: "field-notes" },
    });
  });

  it("POSTs an execute request as JSON", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ...plan, target: { kind: "slide", deckId: "d", slideId: "d-a" } }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(executeDelete({ kind: "slide", deckId: "d", slideId: "d-a" })).resolves.toMatchObject({
      target: { kind: "slide", deckId: "d", slideId: "d-a" },
    });

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];

    expect(JSON.parse(String(init.body))).toEqual({
      intent: "execute",
      target: { kind: "slide", deckId: "d", slideId: "d-a" },
    });
  });

  it("throws the endpoint's own refusal reason", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 409,
        text: async () => "protected deck",
      })),
    );

    await expect(requestDeletePlan({ kind: "deck", deckId: "clockwork" })).rejects.toThrow(
      "protected deck",
    );
  });

  it("rejects a malformed success payload", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ title: "x" }) })),
    );

    await expect(requestDeletePlan({ kind: "deck", deckId: "x" })).rejects.toThrow(
      "malformed delete response",
    );
  });
});
