import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExportSettings } from "./exportSidecar";
import {
  fetchExportStatus,
  requestTranscode,
  runExport,
  saveExportSettings,
} from "./exportClient";

const SETTINGS: ExportSettings = {
  version: 1,
  image: { codec: "webp", quality: 80 },
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("fetchExportStatus", () => {
  it("returns availability and settings on the ok path", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ enabled: true, toolsAvailable: true, settings: SETTINGS }),
    }) as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchExportStatus("demo");

    expect(fetchMock).toHaveBeenCalledWith("/__shuttle/export-settings?deck=demo");
    expect(result).toEqual({ available: true, toolsAvailable: true, settings: SETTINGS });
  });

  it("encodes the deck id in the query string", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ enabled: true, toolsAvailable: false, settings: null }),
    }) as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);

    await fetchExportStatus("a deck/b");

    expect(fetchMock).toHaveBeenCalledWith("/__shuttle/export-settings?deck=a%20deck%2Fb");
  });

  it("falls back to unavailable when the response is not ok", async () => {
    const fetchMock = vi.fn(async () => ({ ok: false }) as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchExportStatus("demo");

    expect(result).toEqual({ available: false, toolsAvailable: false, settings: null });
  });

  it("falls back to unavailable when fetch throws", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("no dev server");
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchExportStatus("demo");

    expect(result).toEqual({ available: false, toolsAvailable: false, settings: null });
  });

  it("falls back to unavailable when a 200 response has a non-JSON body", async () => {
    // e.g. a static host answering every path with the SPA fallback (200,
    // HTML) instead of the dev endpoint's own JSON handshake.
    const fetchMock = vi.fn(
      async () =>
        ({
          ok: true,
          json: async () => {
            throw new SyntaxError("Unexpected token '<'");
          },
        }) as unknown as Response,
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchExportStatus("demo");

    expect(result).toEqual({ available: false, toolsAvailable: false, settings: null });
  });
});

describe("saveExportSettings", () => {
  it("posts the settings and returns true on the ok path", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true }) as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);

    const result = await saveExportSettings("demo", SETTINGS);

    expect(result).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith("/__shuttle/export-settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deckId: "demo", settings: SETTINGS }),
    });
  });

  it("returns false when the response is not ok", async () => {
    const fetchMock = vi.fn(async () => ({ ok: false }) as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);

    const result = await saveExportSettings("demo", SETTINGS);

    expect(result).toBe(false);
  });

  it("returns false when fetch throws", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("no dev server");
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await saveExportSettings("demo", SETTINGS);

    expect(result).toBe(false);
  });
});

describe("requestTranscode", () => {
  const REPORT = {
    toolsAvailable: true,
    items: [{ file: "a.png", kind: "image", masterBytes: 100, packedBytes: 50, packedFileName: "a.webp" }],
  };

  it("posts settings and returns the report on the ok path", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => REPORT,
    }) as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);

    const result = await requestTranscode("demo", SETTINGS);

    expect(fetchMock).toHaveBeenCalledWith("/__shuttle/transcode", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deckId: "demo", settings: SETTINGS }),
    });
    expect(result).toEqual(REPORT);
  });

  it("returns null when the response is not ok", async () => {
    const fetchMock = vi.fn(async () => ({ ok: false }) as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);

    const result = await requestTranscode("demo", SETTINGS);

    expect(result).toBeNull();
  });

  it("returns null when fetch throws", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("no dev server");
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await requestTranscode("demo", SETTINGS);

    expect(result).toBeNull();
  });

  it("returns null when a 200 response has a non-JSON body", async () => {
    const fetchMock = vi.fn(
      async () =>
        ({
          ok: true,
          json: async () => {
            throw new SyntaxError("Unexpected token '<'");
          },
        }) as unknown as Response,
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await requestTranscode("demo", SETTINGS);

    expect(result).toBeNull();
  });
});

describe("runExport", () => {
  it("posts the deck id and returns the artifact result on the ok path", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ artifactPath: "dist/decks/demo/index.html", artifactBytes: 1234 }),
    }) as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);

    const result = await runExport("demo");

    expect(fetchMock).toHaveBeenCalledWith("/__shuttle/export-run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deckId: "demo" }),
    });
    expect(result).toEqual({ artifactPath: "dist/decks/demo/index.html", artifactBytes: 1234 });
  });

  it("returns the response text as the error when not ok", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: false,
      text: async () => "unknown deck \"demo\"",
    }) as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);

    const result = await runExport("demo");

    expect(result).toEqual({ error: 'unknown deck "demo"' });
  });

  it("returns a stringified error when fetch throws", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("no dev server");
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await runExport("demo");

    expect(result).toEqual({ error: String(new TypeError("no dev server")) });
  });

  it("returns a stringified error when a 200 response has a non-JSON body", async () => {
    const bodyError = new SyntaxError("Unexpected token '<'");
    const fetchMock = vi.fn(
      async () =>
        ({
          ok: true,
          json: async () => {
            throw bodyError;
          },
        }) as unknown as Response,
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await runExport("demo");

    expect(result).toEqual({ error: String(bodyError) });
  });
});
