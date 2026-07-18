import { describe, expect, it } from "vitest";
import { DEFAULT_EXPORT_SETTINGS, parseExportSettings } from "./exportSidecar";

describe("parseExportSettings", () => {
  it("accepts the default settings round-trip", () => {
    expect(parseExportSettings(JSON.parse(JSON.stringify(DEFAULT_EXPORT_SETTINGS)))).toEqual(
      DEFAULT_EXPORT_SETTINGS,
    );
  });

  it("accepts a sparse sidecar as per-kind pass-through", () => {
    expect(parseExportSettings({ version: 1 })).toEqual({ version: 1 });
    expect(parseExportSettings({ version: 1, image: { codec: "avif", quality: 55 } })).toEqual({
      version: 1,
      image: { codec: "avif", quality: 55 },
    });
  });

  it("rejects wrong versions, codecs, and out-of-range numbers", () => {
    expect(parseExportSettings(null)).toBeNull();
    expect(parseExportSettings({ version: 2 })).toBeNull();
    expect(parseExportSettings({ version: 1, image: { codec: "jpeg", quality: 80 } })).toBeNull();
    expect(parseExportSettings({ version: 1, image: { codec: "webp", quality: 0 } })).toBeNull();
    expect(parseExportSettings({ version: 1, video: { codec: "h264", crf: 90, maxHeight: 540 } })).toBeNull();
    expect(parseExportSettings({ version: 1, audio: { codec: "aac", bitrate: "64" } })).toBeNull();
  });
});
