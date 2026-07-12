import { describe, expect, it, vi } from "vitest";
import {
  buildDecks,
  DEFAULT_DECK_ID,
  deckCatalog,
  getDeck,
  resolveActiveDeckId,
} from "./registry";

describe("deck registry", () => {
  it("defaults to the deep-time deck", () => {
    expect(DEFAULT_DECK_ID).toBe("deep-time");
  });

  it("discovers filesystem decks from their metadata sidecars", () => {
    const ids = deckCatalog.map((meta) => meta.id);

    expect(ids).toEqual([
      "clockwork",
      "deep-time",
      "instrument",
      "payload",
      "service-overview",
      "spectra",
      "springs",
    ]);
    for (const meta of deckCatalog) {
      expect(meta.title).toBeTruthy();
    }
  });

  it("merges metadata with content into a full deck", () => {
    const deepTime = getDeck("deep-time");

    expect(deepTime).toBeDefined();
    expect(deepTime?.title).toBe("Deep Time");
    expect(deepTime!.scenes.length).toBeGreaterThan(0);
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
    expect(resolveActiveDeckId("?deck=spectra")).toBe("spectra");
    expect(resolveActiveDeckId("?deck=instrument")).toBe("instrument");
    expect(resolveActiveDeckId("?deck=does-not-exist")).toBe(DEFAULT_DECK_ID);
    expect(resolveActiveDeckId("")).toBe(DEFAULT_DECK_ID);
  });
});

function fixtureModules(layout?: unknown) {
  const scenes = ["a", "b", "c"].map((id, index) => ({
    id,
    kind: "custom" as const,
    x: index * 1000,
    y: 0,
    width: 960,
    height: 540,
    title: id.toUpperCase(),
  }));

  return {
    metas: {
      "../../decks/fixture/deck.meta.json": { default: { id: "fixture", title: "Fixture" } },
    },
    contents: {
      "../../decks/fixture/index.ts": {
        default: {
          scenes,
          cameraTargets: scenes.map((scene) => ({
            id: scene.id,
            x: scene.x + 480,
            y: 270,
            scale: 1,
          })),
          route: ["a", "b", "c"],
        },
      },
    },
    layouts: (layout === undefined
      ? {}
      : { "../../decks/fixture/deck.layout.json": { default: layout } }) as Record<
      string,
      { default: unknown }
    >,
  };
}

describe("deck.layout.json sidecar merge", () => {
  it("reorders and orphans a deck's scenes from its sidecar", () => {
    const { metas, contents, layouts } = fixtureModules({
      version: 1,
      route: ["c", "a"],
      scenes: { b: { x: 4800, y: 320 } },
    });
    const fixture = buildDecks(metas, contents, layouts).fixture;

    expect(fixture.route).toEqual(["c", "a"]);
    expect(fixture.scenes.find((scene) => scene.id === "b")).toMatchObject({ x: 4800, y: 320 });
  });

  it("drops sidecar route ids for scenes the deck no longer has", () => {
    const { metas, contents, layouts } = fixtureModules({ version: 1, route: ["c", "ghost", "a"] });

    expect(buildDecks(metas, contents, layouts).fixture.route).toEqual(["c", "a"]);
  });

  it("falls back to the authored deck for a malformed sidecar", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { metas, contents, layouts } = fixtureModules({ version: 99, route: ["c"] });

    expect(buildDecks(metas, contents, layouts).fixture.route).toEqual(["a", "b", "c"]);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("builds decks untouched when no sidecar exists", () => {
    const { metas, contents, layouts } = fixtureModules();

    expect(buildDecks(metas, contents, layouts).fixture.route).toEqual(["a", "b", "c"]);
  });
});
