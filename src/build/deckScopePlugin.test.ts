import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { scopeDeckGlobs, deckScopePlugin } from "./deckScopePlugin";

const registrySource = readFileSync(
  path.resolve(__dirname, "../decks/registry.ts"),
  "utf8",
);

describe("scopeDeckGlobs", () => {
  it("narrows every deck glob in the real registry source to the built deck", () => {
    const scoped = scopeDeckGlobs(registrySource, "payload");

    expect(scoped).not.toBeNull();
    expect(scoped).not.toContain("decks/*/");
    expect(scoped?.match(/decks\/payload\//g)).toHaveLength(3);
  });

  it("returns null for modules without a deck glob", () => {
    expect(scopeDeckGlobs("export const x = 1;\n", "payload")).toBeNull();
  });

  it("rejects a deck id that is not a plain slug", () => {
    expect(() => scopeDeckGlobs(registrySource, "../escape")).toThrow(/deck id/);
  });
});

describe("deckScopePlugin", () => {
  it("transforms ts modules containing deck globs during a deck build", () => {
    const plugin = deckScopePlugin("payload");
    const transform = plugin.transform as (
      code: string,
      id: string,
    ) => { code: string } | null;

    const result = transform(registrySource, "/repo/src/decks/registry.ts");

    expect(result?.code).toContain("decks/payload/");
    expect(result?.code).not.toContain("decks/*/");
  });

  it("ignores non-ts modules and modules without globs", () => {
    const plugin = deckScopePlugin("payload");
    const transform = plugin.transform as (
      code: string,
      id: string,
    ) => { code: string } | null;

    expect(transform("decks/*/ in a stylesheet", "/repo/src/styles/global.css")).toBeNull();
    expect(transform("export const x = 1;\n", "/repo/src/decks/registry.ts")).toBeNull();
  });
});
