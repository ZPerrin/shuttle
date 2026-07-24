import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExportSettings } from "../../../webapp/src/persistence/exportSidecar";
import { bakedExport, fetchExportStatus, requestTranscode } from "./exportService";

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
    const baked = { settings: SETTINGS, masterBytes: { "still-overview.png": 212605 } };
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

describe("requestTranscode", () => {
  const REPORT = {
    toolsAvailable: true,
    items: [
      { file: "still-seahorse.png", kind: "image", masterBytes: 264503, packedBytes: 28888, packedFileName: "still-seahorse.webp" },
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
