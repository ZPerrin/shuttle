import { describe, expect, it } from "vitest";
import { deckBuildOptions } from "./exportConfig";

describe("deckBuildOptions", () => {
  it("uses relative base and a deck-scoped outDir when a deck is set", () => {
    const options = deckBuildOptions("spectra");

    expect(options.base).toBe("./");
    expect(options.outDir).toBe("../dist/decks/spectra");
    expect(options.isDeckBuild).toBe(true);
    expect(options.assetsInlineLimit).toBe(Number.MAX_SAFE_INTEGER);
    expect(options.define.__DEFAULT_DECK__).toBe('"spectra"');
    expect(options.define.__SHUTTLE_DECK__).toBe('"spectra"');
    expect(options.define.__SHUTTLE_EXPORT_SETTINGS__).toBe("null");
    expect(options.publicDir).toBe(false);
    expect(options.deckId).toBe("spectra");
  });

  it("defaults to root base, dist outDir, and the clockwork default when unset", () => {
    const options = deckBuildOptions(undefined);

    expect(options.base).toBe("/");
    expect(options.outDir).toBe("../dist");
    expect(options.isDeckBuild).toBe(false);
    expect(options.assetsInlineLimit).toBe(4096);
    expect(options.define.__DEFAULT_DECK__).toBe('"clockwork"');
    expect(options.define.__SHUTTLE_DECK__).toBe("null");
    expect(options.define.__SHUTTLE_EXPORT_SETTINGS__).toBe("null");
    expect(options.publicDir).toBe("public");
    expect(options.deckId).toBeUndefined();
  });

  it("treats an empty string as unset", () => {
    expect(deckBuildOptions("").base).toBe("/");
  });
});
