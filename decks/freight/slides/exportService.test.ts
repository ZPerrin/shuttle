import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExportSettings } from "../../../src/persistence/exportSidecar";
import {
  bakedExport,
  fetchExportStatus,
  requestTranscode,
  runExport,
  saveExportSettings,
} from "./exportService";

const SETTINGS: ExportSettings = {
  version: 1,
  image: { codec: "webp", quality: 80 },
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("bakedExport", () => {
  it("returns the baked value when the define is present", () => {
    const baked = { settings: SETTINGS, masterBytes: { "plate-ridgeline.png": 89024 } };
    vi.stubGlobal("__SHUTTLE_EXPORT_SETTINGS__", baked);
    expect(bakedExport()).toEqual(baked);
  });

  it("returns null when the define is absent (dev)", () => {
    vi.stubGlobal("__SHUTTLE_EXPORT_SETTINGS__", null);
    expect(bakedExport()).toBeNull();
  });
});

describe("fetchExportStatus", () => {
  it("returns availability and settings on the ok path", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ enabled: true, toolsAvailable: true, settings: SETTINGS }),
    }) as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchExportStatus("freight");

    expect(fetchMock).toHaveBeenCalledWith("/__shuttle/export-settings?deck=freight");
    expect(result).toEqual({ available: true, toolsAvailable: true, settings: SETTINGS });
  });

  it("falls back to unavailable when fetch throws", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("no dev server");
    });
    vi.stubGlobal("fetch", fetchMock);

    expect(await fetchExportStatus("freight")).toEqual({
      available: false,
      toolsAvailable: false,
      settings: null,
    });
  });
});

describe("saveExportSettings", () => {
  it("posts the settings and returns true on the ok path", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true }) as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);

    expect(await saveExportSettings("freight", SETTINGS)).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith("/__shuttle/export-settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deckId: "freight", settings: SETTINGS }),
    });
  });

  it("returns false when fetch throws", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("no dev server");
    });
    vi.stubGlobal("fetch", fetchMock);

    expect(await saveExportSettings("freight", SETTINGS)).toBe(false);
  });
});

describe("requestTranscode", () => {
  const REPORT = {
    toolsAvailable: true,
    items: [
      { file: "plate-orb.png", kind: "image", masterBytes: 314541, packedBytes: 28888, packedFileName: "plate-orb.webp" },
    ],
  };

  it("posts settings and returns the report on the ok path", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => REPORT,
    }) as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);

    const result = await requestTranscode("freight", SETTINGS);

    expect(fetchMock).toHaveBeenCalledWith("/__shuttle/transcode", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deckId: "freight", settings: SETTINGS }),
    });
    expect(result).toEqual(REPORT);
  });

  it("returns null when fetch throws", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("no dev server");
    });
    vi.stubGlobal("fetch", fetchMock);

    expect(await requestTranscode("freight", SETTINGS)).toBeNull();
  });
});

describe("runExport", () => {
  it("posts the deck id and returns the artifact result on the ok path", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ artifactPath: "dist/decks/freight/index.html", artifactBytes: 1234 }),
    }) as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);

    const result = await runExport("freight");

    expect(fetchMock).toHaveBeenCalledWith("/__shuttle/export-run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deckId: "freight" }),
    });
    expect(result).toEqual({ artifactPath: "dist/decks/freight/index.html", artifactBytes: 1234 });
  });

  it("returns the response text as the error when not ok", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: false,
      text: async () => "bench tools unavailable",
    }) as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);

    expect(await runExport("freight")).toEqual({ error: "bench tools unavailable" });
  });
});
