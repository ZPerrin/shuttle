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
      "freight",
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
    expect(deepTime!.slides.length).toBeGreaterThan(0);
  });

  it("gives each deck one viewport target and route entry per slide with unique ids", () => {
    for (const meta of deckCatalog) {
      const deck = getDeck(meta.id)!;
      const slideIds = deck.slides.map((slide) => slide.id);

      expect(deck.viewportTargets).toHaveLength(deck.slides.length);
      expect(deck.slideRoute).toEqual(slideIds);
      expect(new Set(slideIds).size).toBe(slideIds.length);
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
  const slides = ["a", "b", "c"].map((id, index) => ({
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
          slides,
          viewportTargets: slides.map((slide) => ({
            id: slide.id,
            x: slide.x + 480,
            y: 270,
            scale: 1,
          })),
          slideRoute: ["a", "b", "c"],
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
  it("reorders and orphans a deck's slides from its sidecar", () => {
    const { metas, contents, layouts } = fixtureModules({
      version: 1,
      slideRoute: ["c", "a"],
      slides: { b: { x: 4800, y: 320 } },
    });
    const fixture = buildDecks(metas, contents, layouts).fixture;

    expect(fixture.slideRoute).toEqual(["c", "a"]);
    expect(fixture.slides.find((slide) => slide.id === "b")).toMatchObject({ x: 4800, y: 320 });
  });

  it("drops sidecar route ids for slides the deck no longer has", () => {
    const { metas, contents, layouts } = fixtureModules({ version: 1, slideRoute: ["c", "ghost", "a"] });

    expect(buildDecks(metas, contents, layouts).fixture.slideRoute).toEqual(["c", "a"]);
  });

  it("falls back to the authored deck for a malformed sidecar", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { metas, contents, layouts } = fixtureModules({ version: 99, slideRoute: ["c"] });

    expect(buildDecks(metas, contents, layouts).fixture.slideRoute).toEqual(["a", "b", "c"]);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("builds decks untouched when no sidecar exists", () => {
    const { metas, contents, layouts } = fixtureModules();

    expect(buildDecks(metas, contents, layouts).fixture.slideRoute).toEqual(["a", "b", "c"]);
  });
});
