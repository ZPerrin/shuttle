import { describe, expect, it } from "vitest";
import type { SlideDefinition } from "../slides/types";
import { stackOrderFromLead } from "./deckLayout";
import {
  arrangeDeckGroupAsRow,
  arrangeDeckGroupAsStack,
  arrangeDecksOnCanvas,
  clearRightNeighborsForExpandedDeck,
  layoutSlidesForDeckMode,
} from "./deckArrangement";

const originSlide: SlideDefinition = {
  id: "origin",
  x: 0,
  y: 0,
  width: 960,
  height: 540,
};

describe("deckArrangement", () => {
  it("arranges collapsed decks across the canvas by mode", () => {
    const decks: SlideDefinition[] = [
      { id: "a1", deckId: "a", x: 0, y: 0, width: 960, height: 540 },
      { id: "a2", deckId: "a", x: 28, y: 22, width: 960, height: 540 },
      { id: "b1", deckId: "b", x: 0, y: 1500, width: 960, height: 540 },
      { id: "c1", deckId: "c", x: 0, y: 3000, width: 960, height: 540 },
    ];
    const at = (result: SlideDefinition[], id: string) =>
      result.find((slide) => slide.id === id) as SlideDefinition;

    // Row: deck anchors spread along x, all sharing y = 0; stacks keep offset.
    const row = arrangeDecksOnCanvas({ slides: decks, arrangement: "row" });
    expect(at(row, "a1")).toMatchObject({ x: 0, y: 0 });
    expect(at(row, "a2")).toMatchObject({ x: 28, y: 22 });
    expect(at(row, "b1")).toMatchObject({ x: 1500, y: 0 });
    expect(at(row, "c1")).toMatchObject({ x: 3000, y: 0 });

    // Column: anchors spread along y, all sharing x = 0.
    const column = arrangeDecksOnCanvas({ slides: decks, arrangement: "column" });
    expect(at(column, "b1")).toMatchObject({ x: 0, y: 1500 });
    expect(at(column, "c1")).toMatchObject({ x: 0, y: 3000 });

    // Free leaves every slide untouched.
    expect(arrangeDecksOnCanvas({ slides: decks, arrangement: "free" })).toEqual(decks);
  });

  // PIN (C5 column-path merge): before this unit, `arrangeSlidesAsDeckStacks`
  // and `arrangeDecksOnCanvas({arrangement:"column"})` were two independent
  // implementations that agreed only when array order happened to match
  // position order. They're now one implementation (`arrangeDecksOnCanvas`)
  // parameterized by `groupOrder`, so both original call-site outputs are
  // reproducible on request — proven here against out-of-order input where
  // the two orderings genuinely diverge (see deckLayout.test.ts history /
  // review C5 for the pre-merge pinning of both raw outputs).
  it("preserves both original column orderings via the `groupOrder` param", () => {
    const outOfOrderDecks: SlideDefinition[] = [
      { ...originSlide, id: "c1", deckId: "c", x: 0, y: 3000 },
      { ...originSlide, id: "a1", deckId: "a", x: 0, y: 0 },
      { ...originSlide, id: "b1", deckId: "b", x: 0, y: 1500 },
    ];

    // Old `arrangeSlidesAsDeckStacks` behavior: decks placed in the order
    // they first appear in `slides` (array/insertion order) — c, a, b.
    const insertionOrdered = arrangeDecksOnCanvas({
      slides: outOfOrderDecks,
      arrangement: "column",
      groupOrder: "insertion",
    });
    expect(insertionOrdered.map(({ id, y }) => ({ id, y }))).toEqual([
      { id: "c1", y: 0 },
      { id: "a1", y: 1500 },
      { id: "b1", y: 3000 },
    ]);

    // Old `arrangeDecksOnCanvas` behavior (default, unchanged): decks placed
    // by current anchor position (top-to-bottom) — a, b, c.
    const positionOrdered = arrangeDecksOnCanvas({
      slides: outOfOrderDecks,
      arrangement: "column",
    });
    expect(positionOrdered.map(({ id, y }) => ({ id, y }))).toEqual([
      { id: "c1", y: 3000 },
      { id: "a1", y: 0 },
      { id: "b1", y: 1500 },
    ]);
  });

  it("pushes right-hand band neighbours clear of an expanded deck", () => {
    const slides: SlideDefinition[] = [
      // Deck A rowed out — three cards wide from x = 0.
      { id: "a1", deckId: "a", x: 0, y: 0, width: 960, height: 540 },
      { id: "a2", deckId: "a", x: 1280, y: 0, width: 960, height: 540 },
      { id: "a3", deckId: "a", x: 2560, y: 0, width: 960, height: 540 },
      { id: "b1", deckId: "b", x: 1500, y: 0, width: 960, height: 540 }, // same band, right → occluded
      { id: "c1", deckId: "c", x: 1500, y: 1500, width: 960, height: 540 }, // different band → safe
      { id: "z1", deckId: "z", x: -1500, y: 0, width: 960, height: 540 }, // to the left → safe
    ];
    const cleared = clearRightNeighborsForExpandedDeck(slides, "a");
    const at = (id: string) => cleared.find((slide) => slide.id === id) as SlideDefinition;

    // A spans x=0..3520 → overflow beyond one card (960) is 2560.
    expect(at("b1").x).toBe(1500 + 2560);
    expect(at("c1").x).toBe(1500);
    expect(at("z1").x).toBe(-1500);
    expect(at("a1").x).toBe(0);
  });

  it("keeps composed decks in independent stacks and expansion lanes", () => {
    const slides: SlideDefinition[] = [
      { ...originSlide, id: "a-1", deckId: "a" },
      { ...originSlide, id: "a-2", deckId: "a" },
      { ...originSlide, id: "b-1", deckId: "b" },
      { ...originSlide, id: "b-2", deckId: "b" },
    ];
    const stacks = arrangeDecksOnCanvas({
      slides,
      arrangement: "column",
      leadSlideId: "a-2",
      groupOrder: "insertion",
    });

    expect(stacks.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: "a-1", x: 28, y: 22 },
      { id: "a-2", x: 0, y: 0 },
      { id: "b-1", x: 0, y: 1500 },
      { id: "b-2", x: 28, y: 1522 },
    ]);

    const onlyBExpanded = arrangeDeckGroupAsRow({ slides: stacks, deckId: "b" });

    expect(onlyBExpanded.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: "a-1", x: 28, y: 22 },
      { id: "a-2", x: 0, y: 0 },
      { id: "b-1", x: 0, y: 1500 },
      { id: "b-2", x: 1280, y: 1500 },
    ]);

    const bCollapsedAgain = arrangeDeckGroupAsStack({
      slides: onlyBExpanded,
      deckId: "b",
      leadSlideId: "b-2",
    });

    expect(bCollapsedAgain.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: "a-1", x: 28, y: 22 },
      { id: "a-2", x: 0, y: 0 },
      { id: "b-1", x: 28, y: 1522 },
      { id: "b-2", x: 0, y: 1500 },
    ]);

    const bExpandedInRouteOrder = arrangeDeckGroupAsRow({
      slides: bCollapsedAgain,
      deckId: "b",
      orderedSlideIds: ["b-1", "b-2"],
    });

    expect(bExpandedInRouteOrder.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: "a-1", x: 28, y: 22 },
      { id: "a-2", x: 0, y: 0 },
      { id: "b-1", x: 0, y: 1500 },
      { id: "b-2", x: 1280, y: 1500 },
    ]);
  });

  describe("layoutSlidesForDeckMode", () => {
    it("single-deck scene: treats all slides as one flat deck, ignoring any stray deckId", () => {
      const slides: SlideDefinition[] = [
        { ...originSlide, id: "s1" },
        // A stray deckId here must NOT trigger composed-scene grouping when
        // isCanvasScene is explicitly false — this is the "mixed set" behavior
        // this unit pinned deliberately (review C5).
        { ...originSlide, id: "s2", deckId: "phantom" },
      ];

      const stacked = layoutSlidesForDeckMode({
        slides,
        mode: "stack",
        isCanvasScene: false,
        leadSlideId: "s2",
      });

      // Flat single-deck stack: s2 (the lead) projects to the front (anchor),
      // s1 behind it — exactly `arrangeSlidesAsDeckStack`'s own behavior,
      // with the "phantom" deckId having no bearing on the result.
      expect(stacked.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
        { id: "s1", x: 28, y: 22 },
        { id: "s2", x: 0, y: 0 },
      ]);
    });

    it("composed scene with no resolvable target deck: columns every deck by insertion order", () => {
      const slides: SlideDefinition[] = [
        { ...originSlide, id: "c1", deckId: "c", x: 0, y: 3000 },
        { ...originSlide, id: "a1", deckId: "a", x: 0, y: 0 },
        { ...originSlide, id: "b1", deckId: "b", x: 0, y: 1500 },
      ];

      // No leadSlideId → targetDeckId is undefined → falls through to the
      // "collapse every deck" path, insertion-ordered (matches the retired
      // `arrangeSlidesAsDeckStacks`'s behavior exactly).
      const result = layoutSlidesForDeckMode({
        slides,
        mode: "stack",
        isCanvasScene: true,
      });

      expect(result.map(({ id, y }) => ({ id, y }))).toEqual([
        { id: "c1", y: 0 },
        { id: "a1", y: 1500 },
        { id: "b1", y: 3000 },
      ]);
    });

    it("composed scene with a resolvable target deck: only that deck's group moves", () => {
      const slides: SlideDefinition[] = [
        { ...originSlide, id: "a-1", deckId: "a" },
        { ...originSlide, id: "a-2", deckId: "a" },
        { ...originSlide, id: "b-1", deckId: "b" },
      ];

      const result = layoutSlidesForDeckMode({
        slides,
        mode: "unstacked",
        isCanvasScene: true,
        leadSlideId: "a-1",
      });

      expect(result.find((slide) => slide.id === "b-1")).toMatchObject({ x: 0, y: 0 });
      expect(result.find((slide) => slide.id === "a-2")?.x).toBeGreaterThan(0);
    });

    it("stackOrderFromLead stays the shared ordering primitive both scenes build on", () => {
      expect(stackOrderFromLead([{ id: "x" }, { id: "y" }], "y")).toEqual(["y", "x"]);
    });
  });
});
