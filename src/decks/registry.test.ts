import { describe, expect, it } from "vitest";
import { DEFAULT_DECK_ID, deckCatalog, getDeck, resolveActiveDeckId } from "./registry";

describe("deck registry", () => {
  it("defaults to the demo deck", () => {
    expect(DEFAULT_DECK_ID).toBe("demo");
  });

  it("discovers filesystem decks from their metadata sidecars", () => {
    const ids = deckCatalog.map((meta) => meta.id);

    expect(ids).toContain("demo");
    expect(ids).toContain("instrument");
    const demo = deckCatalog.find((meta) => meta.id === "demo");
    expect(demo?.title).toBeTruthy();
  });

  it("merges metadata with content into a full deck", () => {
    const demo = getDeck("demo");

    expect(demo).toBeDefined();
    expect(demo?.title).toBeTruthy();
    expect(demo!.scenes.length).toBeGreaterThan(0);
  });

  it("gives each deck one camera target and route entry per scene with unique ids", () => {
    for (const meta of deckCatalog) {
      const deck = getDeck(meta.id)!;
      const sceneIds = deck.scenes.map((scene) => scene.id);

      expect(deck.cameraTargets).toHaveLength(deck.scenes.length);
      expect(deck.route).toEqual(sceneIds);
      expect(new Set(sceneIds).size).toBe(sceneIds.length);
    }
  });

  it("resolves the active deck from a ?deck= param and falls back to the default", () => {
    expect(resolveActiveDeckId("?deck=demo")).toBe("demo");
    expect(resolveActiveDeckId("?deck=instrument")).toBe("instrument");
    expect(resolveActiveDeckId("?deck=does-not-exist")).toBe(DEFAULT_DECK_ID);
    expect(resolveActiveDeckId("")).toBe(DEFAULT_DECK_ID);
  });
});
