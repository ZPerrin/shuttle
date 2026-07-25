import { describe, expect, it, vi } from "vitest";
import {
  buildDecks,
  CANVAS_DECK_ORDER,
  DEFAULT_DECK_ID,
  deckCatalog,
  getDeck,
} from "./registry";
import { SHIPPED_DEMO_DECK_IDS } from "./ownership";

describe("deck registry", () => {
  it("defaults to the clockwork deck", () => {
    expect(DEFAULT_DECK_ID).toBe("clockwork");
  });

  it("orders the catalog by canvas order, unknown decks trailing alphabetically", () => {
    const ids = deckCatalog.map((meta) => meta.id);
    // Every canvas-ordered deck must actually register — a filter here would
    // let a deck silently drop out of the roster and still pass. New decks
    // are unaffected: they land in the alphabetical extras below.
    const named = CANVAS_DECK_ORDER;

    expect(ids.slice(0, named.length)).toEqual(named);

    const extras = ids.slice(named.length);
    expect(extras).toEqual([...extras].sort((a, b) => a.localeCompare(b)));

    for (const meta of deckCatalog) {
      expect(meta.title).toBeTruthy();
    }
  });

  it("protects every shipped demo deck with explicit ownership metadata", () => {
    expect(CANVAS_DECK_ORDER).toEqual(SHIPPED_DEMO_DECK_IDS);

    for (const deckId of SHIPPED_DEMO_DECK_IDS) {
      const meta = deckCatalog.find((candidate) => candidate.id === deckId);

      expect(meta?.ownership).toEqual({ author: "shuttle", deletion: "protected" });
    }
  });

  it("merges metadata with content into a full deck", () => {
    const clockwork = getDeck("clockwork");

    expect(clockwork).toBeDefined();
    expect(clockwork?.title).toBe("Clockwork");
    expect(clockwork!.slides.length).toBeGreaterThan(0);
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
