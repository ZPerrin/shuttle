import { describe, expect, it, vi } from "vitest";
import type { Deck } from "../decks/types";
import type { ViewportFrame } from "../canvas/frames";
import { applyDeckLayout, DECK_LAYOUT_VERSION, serializeDeckLayout } from "./layoutSidecar";

function makeDeck(id: string, slideIds: string[]): Deck {
  return {
    id,
    title: id,
    slides: slideIds.map((slideId, index) => ({
      id: slideId,
      kind: "custom",
      x: index * 1000,
      y: 0,
      width: 960,
      height: 540,
      title: slideId,
    })),
    viewportTargets: slideIds.map((slideId, index) => ({
      id: slideId,
      x: index * 1000 + 480,
      y: 270,
      scale: 1,
    })),
    slideRoute: [...slideIds],
  };
}

function frameFor(slideId: string, suffix = "001"): ViewportFrame {
  return {
    id: `${slideId}-frame-${suffix}`,
    slideId,
    label: `${slideId} frame ${suffix}`,
    target: { id: `${slideId}-frame-${suffix}`, x: 0, y: 0, scale: 1 },
  };
}

describe("serializeDeckLayout", () => {
  it("maps the frame route to slide ids in stop order", () => {
    const deck = makeDeck("demo", ["a", "b", "c"]);
    const frames = ["a", "b", "c"].map((id) => frameFor(id));

    expect(
      serializeDeckLayout({
        deck,
        frames,
        routeFrameIds: ["c-frame-001", "a-frame-001", "b-frame-001"],
      }),
    ).toEqual({ version: DECK_LAYOUT_VERSION, slideRoute: ["c", "a", "b"] });
  });

  it("filters a composed route down to the deck's own slides", () => {
    const deck = makeDeck("demo", ["a", "b"]);
    const frames = [frameFor("a"), frameFor("x"), frameFor("b")];

    expect(
      serializeDeckLayout({
        deck,
        frames,
        routeFrameIds: ["x-frame-001", "b-frame-001", "a-frame-001"],
      }).slideRoute,
    ).toEqual(["b", "a"]);
  });

  it("collapses a slide with several route stops to its first stop", () => {
    const deck = makeDeck("demo", ["a", "b"]);
    const frames = [frameFor("a"), frameFor("a", "002"), frameFor("b")];

    expect(
      serializeDeckLayout({
        deck,
        frames,
        routeFrameIds: ["a-frame-001", "b-frame-001", "a-frame-002"],
      }).slideRoute,
    ).toEqual(["a", "b"]);
  });

  it("keeps framed slides that left the route out of the sidecar route", () => {
    const deck = makeDeck("demo", ["a", "b"]);
    const frames = [frameFor("a"), frameFor("b")];

    expect(
      serializeDeckLayout({ deck, frames, routeFrameIds: ["b-frame-001"] }).slideRoute,
    ).toEqual(["b"]);
  });

  it("persists an emptied route as an explicit empty override", () => {
    const deck = makeDeck("demo", ["a"]);

    expect(
      serializeDeckLayout({ deck, frames: [frameFor("a")], routeFrameIds: [] }),
    ).toEqual({ version: DECK_LAYOUT_VERSION, slideRoute: [] });
  });
});

describe("applyDeckLayout", () => {
  it("replaces the authored route", () => {
    const deck = makeDeck("demo", ["a", "b", "c"]);

    expect(applyDeckLayout(deck, { version: 1, slideRoute: ["c", "a"] }).slideRoute).toEqual(["c", "a"]);
  });

  it("drops stale slide ids from the sidecar route", () => {
    const deck = makeDeck("demo", ["a", "b"]);

    expect(applyDeckLayout(deck, { version: 1, slideRoute: ["b", "ghost", "a"] }).slideRoute).toEqual([
      "b",
      "a",
    ]);
  });

  it("applies per-slide position overrides from hand-authored sidecars", () => {
    const deck = makeDeck("demo", ["a", "b"]);
    const merged = applyDeckLayout(deck, {
      version: 1,
      slideRoute: ["a", "b"],
      slides: { b: { x: 4800, y: 320 } },
    });

    expect(merged.slides.find((slide) => slide.id === "b")).toMatchObject({ x: 4800, y: 320 });
    expect(merged.slides.find((slide) => slide.id === "a")).toMatchObject({ x: 0, y: 0 });
  });

  it("ignores malformed position overrides", () => {
    const deck = makeDeck("demo", ["a"]);
    const merged = applyDeckLayout(deck, {
      version: 1,
      slideRoute: ["a"],
      slides: { a: { x: "left", y: 320 } },
    });

    expect(merged.slides[0]).toMatchObject({ x: 0, y: 0 });
  });

  it("keeps the authored route when the sidecar omits one", () => {
    const deck = makeDeck("demo", ["a", "b"]);

    expect(applyDeckLayout(deck, { version: 1 }).slideRoute).toEqual(["a", "b"]);
  });

  it("warns and keeps the authored route when a routed deck's sidecar route is empty", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const deck = makeDeck("demo", ["a", "b"]);

    // A stale all-stops-removed sidecar must not silently kill navigation.
    expect(applyDeckLayout(deck, { version: 1, slideRoute: [] }).slideRoute).toEqual(["a", "b"]);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it("warns and keeps the authored route when every sidecar id went stale", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const deck = makeDeck("demo", ["a", "b"]);

    // Filtering drops every id — treat it like an emptied route, not an unroute.
    expect(
      applyDeckLayout(deck, { version: 1, slideRoute: ["ghost", "gone"] }).slideRoute,
    ).toEqual(["a", "b"]);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it("still passes a legitimate reorder through untouched", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const deck = makeDeck("demo", ["a", "b", "c"]);

    expect(applyDeckLayout(deck, { version: 1, slideRoute: ["c", "b", "a"] }).slideRoute).toEqual([
      "c",
      "b",
      "a",
    ]);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("warns and loads as authored for an unknown version", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const deck = makeDeck("demo", ["a", "b"]);

    expect(applyDeckLayout(deck, { version: 2, slideRoute: ["b"] })).toEqual(deck);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it("warns and loads as authored for a non-object sidecar", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const deck = makeDeck("demo", ["a"]);

    expect(applyDeckLayout(deck, ["not", "a", "sidecar"])).toEqual(deck);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});
