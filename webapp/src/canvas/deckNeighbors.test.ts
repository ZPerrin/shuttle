import { describe, expect, it } from "vitest";
import {
  deckAnchors,
  deckSpans,
  neighborDeck,
  neighborDeckByAnchor,
} from "./deckNeighbors";

describe("anchor-based deck navigation", () => {
  it("ignores stack depth when locating a deck", () => {
    const anchors = deckAnchors([
      { deckId: "deep", x: 0, y: 0 },
      { deckId: "deep", x: 28, y: 22 },
      { deckId: "deep", x: 56, y: 44 },
      { deckId: "single", x: 0, y: 1500 },
    ]);

    expect(anchors.get("deep")).toEqual({ x: 0, y: 0 });
    expect(anchors.get("single")).toEqual({ x: 0, y: 1500 });
    expect(neighborDeckByAnchor(anchors, "deep", "right")).toBeNull();
    expect(neighborDeckByAnchor(anchors, "deep", "down")).toBe("single");
  });

  it("walks a grid by its physical rows and columns", () => {
    const anchors = deckAnchors([
      { deckId: "clockwork", x: 0, y: 0 },
      { deckId: "drawn-overview", x: 1320, y: 0 },
      { deckId: "spectra", x: 2640, y: 0 },
      { deckId: "the-lab", x: 0, y: 1240 },
      { deckId: "facet", x: 1320, y: 1240 },
      { deckId: "freight", x: 2640, y: 1240 },
    ]);

    expect(neighborDeckByAnchor(anchors, "clockwork", "right")).toBe("drawn-overview");
    expect(neighborDeckByAnchor(anchors, "drawn-overview", "right")).toBe("spectra");
    expect(neighborDeckByAnchor(anchors, "spectra", "right")).toBeNull();
    expect(neighborDeckByAnchor(anchors, "clockwork", "down")).toBe("the-lab");
    expect(neighborDeckByAnchor(anchors, "drawn-overview", "down")).toBe("facet");
    expect(neighborDeckByAnchor(anchors, "spectra", "down")).toBe("freight");
  });

  it("follows the available axis in row and column arrangements", () => {
    const row = deckAnchors([
      { deckId: "a", x: 0, y: 0 },
      { deckId: "b", x: 1500, y: 0 },
      { deckId: "c", x: 3000, y: 0 },
    ]);
    const column = deckAnchors([
      { deckId: "a", x: 0, y: 0 },
      { deckId: "b", x: 0, y: 1500 },
      { deckId: "c", x: 0, y: 3000 },
    ]);

    expect(neighborDeckByAnchor(row, "a", "right")).toBe("b");
    expect(neighborDeckByAnchor(row, "a", "down")).toBeNull();
    expect(neighborDeckByAnchor(column, "a", "down")).toBe("b");
    expect(neighborDeckByAnchor(column, "a", "right")).toBeNull();
  });
});

describe("deckSpans", () => {
  it("computes each deck's centroid (of slide origins) and bounding extent", () => {
    const spans = deckSpans([
      { deckId: "a", x: 0, y: 0, width: 100, height: 50 },
      { deckId: "a", x: 200, y: 0, width: 100, height: 50 },
      { deckId: "b", x: 500, y: 500, width: 40, height: 20 },
    ]);

    expect(spans.get("a")).toEqual({
      cx: 100,
      cy: 0,
      minX: 0,
      maxX: 300,
      minY: 0,
      maxY: 50,
    });
    expect(spans.get("b")).toEqual({
      cx: 500,
      cy: 500,
      minX: 500,
      maxX: 540,
      minY: 500,
      maxY: 520,
    });
  });

  it("ignores slides without a deckId", () => {
    const spans = deckSpans([{ x: 0, y: 0 }, { deckId: "a", x: 10, y: 10 }]);

    expect(spans.size).toBe(1);
    expect(spans.has("a")).toBe(true);
  });

  it("defaults width/height to 0 when absent", () => {
    const spans = deckSpans([{ deckId: "a", x: 5, y: 5 }]);

    expect(spans.get("a")).toEqual({ cx: 5, cy: 5, minX: 5, maxX: 5, minY: 5, maxY: 5 });
  });
});

describe("neighborDeck", () => {
  it("returns null when fromDeckId is unknown", () => {
    const spans = deckSpans([{ deckId: "a", x: 0, y: 0 }]);

    expect(neighborDeck(spans, "missing", "right")).toBeNull();
  });

  it("returns null when no candidate lies beyond on the primary axis", () => {
    const spans = deckSpans([
      { deckId: "a", x: 0, y: 0 },
      { deckId: "b", x: -100, y: 0 },
    ]);

    expect(neighborDeck(spans, "a", "right")).toBeNull();
  });

  it("picks the nearest deck in the half-plane by centroid delta", () => {
    const spans = deckSpans([
      { deckId: "a", x: 0, y: 0 },
      { deckId: "b", x: 100, y: 0 },
      { deckId: "c", x: 300, y: 0 },
    ]);

    expect(neighborDeck(spans, "a", "right")).toBe("b");
    expect(neighborDeck(spans, "c", "left")).toBe("b");
  });

  // Regression: three decks stacked in one global column at y = 0 / 1500 / 3000.
  // The middle deck is a wide, multi-slide row (its centroid is pushed far
  // right), while the outer decks are single slides at x = 0. The old
  // scoring used |off-axis CENTROID delta|, so the middle deck's stretched
  // centroid made it look "far away" off-axis and the doubled penalty let
  // the far deck (twice the primary-axis distance away) win instead. The
  // fix scores the off-axis term as the GAP BETWEEN EXTENTS, which is 0
  // here because every deck's x-extent overlaps the others' (all decks
  // start at x = 0), so the primary-axis (y) distance alone decides.
  it("does not skip a wide multi-slide deck when navigating vertically", () => {
    const slideWidth = 1600;
    const slideHeight = 900;
    const slides = [
      { deckId: "top", x: 0, y: 0, width: slideWidth, height: slideHeight },
      { deckId: "mid", x: 0, y: 1500, width: slideWidth, height: slideHeight },
      { deckId: "mid", x: 1900, y: 1500, width: slideWidth, height: slideHeight },
      { deckId: "mid", x: 3800, y: 1500, width: slideWidth, height: slideHeight },
      { deckId: "mid", x: 5700, y: 1500, width: slideWidth, height: slideHeight },
      { deckId: "bottom", x: 0, y: 3000, width: slideWidth, height: slideHeight },
    ];
    const spans = deckSpans(slides);

    // Sanity: the middle deck's centroid really is pushed far off to the
    // right of the outer decks' — this is the condition that used to fool
    // the centroid-based off-axis penalty.
    expect(spans.get("mid")!.cx).toBeGreaterThan(2000);

    expect(neighborDeck(spans, "top", "down")).toBe("mid");
    expect(neighborDeck(spans, "bottom", "up")).toBe("mid");
  });
});
