import { describe, expect, it } from "vitest";
import { deckBuildOptions } from "./exportConfig";

describe("deckBuildOptions", () => {
  it("uses relative base and a deck-scoped outDir when a deck is set", () => {
    const options = deckBuildOptions("demo");

    expect(options.base).toBe("./");
    expect(options.outDir).toBe("dist/decks/demo");
    expect(options.isDeckBuild).toBe(true);
    expect(options.define.__DEFAULT_DECK__).toBe('"demo"');
    expect(options.define.__SHUTTLE_DECK__).toBe('"demo"');
  });

  it("defaults to root base, dist outDir, and the demo default when unset", () => {
    const options = deckBuildOptions(undefined);

    expect(options.base).toBe("/");
    expect(options.outDir).toBe("dist");
    expect(options.isDeckBuild).toBe(false);
    expect(options.define.__DEFAULT_DECK__).toBe('"demo"');
    expect(options.define.__SHUTTLE_DECK__).toBe("null");
  });

  it("treats an empty string as unset", () => {
    expect(deckBuildOptions("").base).toBe("/");
  });
});
