import { describe, expect, it } from "vitest";
import { deckHasDrawing, drawnDeckIdsFrom } from "./deckDrawings";

describe("drawnDeckIdsFrom", () => {
  it("reads deck folders off the drawing-sidecar glob keys", () => {
    expect(
      drawnDeckIdsFrom([
        "../../../decks/drawn-overview/deck.drawing.json",
        "../../../decks/atlas/deck.drawing.json",
      ]),
    ).toEqual(new Set(["drawn-overview", "atlas"]));
  });
});

describe("deckHasDrawing", () => {
  it("reads the live decks/ tree — drawn-overview carries a sidecar, an unknown deck doesn't", () => {
    expect(deckHasDrawing("drawn-overview")).toBe(true);
    expect(deckHasDrawing("no-such-deck")).toBe(false);
  });
});
