import { describe, expect, it } from "vitest";
import type { SlideDefinition } from "../slides/types";
import {
  arrangeSlidesAsDeckRow,
  arrangeSlidesAsDeckRows,
  arrangeSlidesAsDeckStack,
  arrangeSlidesAsDeckStacks,
  arrangeDeckGroupAsRow,
  arrangeDeckGroupAsStack,
  CANVAS_SLIDE_SIZE,
  carouselSlideIdsFromLead,
  createSlideAtAttention,
  DECK_ROW_GAP,
} from "./deckLayout";

const originSlide: SlideDefinition = {
  id: "origin",
  x: 0,
  y: 0,
  width: 960,
  height: 540,
};

describe("deckLayout", () => {
  it("creates an empty slide centered at the attention point with a generated id", () => {
    const result = createSlideAtAttention({
      viewport: { x: -100, y: 50, scale: 2 },
      attentionPoint: { x: 500, y: 300 },
    });

    expect(result.slide.id).toMatch(/^slide-[0-9a-f]{8}-[0-9a-f-]{27}$/);
    expect(result.slide).not.toHaveProperty("kind");
    expect(result.slide).toMatchObject({
      x: -180,
      y: -145,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
    });
    expect(result.slide.content).toBeUndefined();
    expect(result.viewportTarget).toEqual({
      id: result.slide.id,
      x: 300,
      y: 125,
      scale: 0.9,
    });

    const second = createSlideAtAttention({
      viewport: { x: -100, y: 50, scale: 2 },
      attentionPoint: { x: 500, y: 300 },
    });

    expect(second.slide.id).not.toBe(result.slide.id);
  });

  it("stacks slides as canonical widescreen deck cards with visible offsets", () => {
    const stackedSlides = arrangeSlidesAsDeckStack({
      slides: [
        originSlide,
        {
          id: "annotation",
          x: 1200,
          y: 80,
          width: 720,
          height: 420,
        },
      ],
      anchor: { x: 100, y: 200 },
    });

    expect(stackedSlides.map(({ id, x, y, width, height }) => ({ id, x, y, width, height }))).toEqual([
      { id: "origin", x: 100, y: 200, width: 960, height: 540 },
      { id: "annotation", x: 128, y: 222, width: 960, height: 540 },
    ]);
  });

  it("can stack slides with the focused slide projected as the top card", () => {
    const slides: SlideDefinition[] = [
      originSlide,
      { ...originSlide, id: "annotation" },
      { ...originSlide, id: "media" },
    ];
    const stackedSlides = arrangeSlidesAsDeckStack({
      slides,
      anchor: { x: 100, y: 200 },
      leadSlideId: "media",
    });

    expect(stackedSlides.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: "origin", x: 128, y: 222 },
      { id: "annotation", x: 156, y: 244 },
      { id: "media", x: 100, y: 200 },
    ]);
    expect(carouselSlideIdsFromLead(slides, "media")).toEqual([
      "media",
      "origin",
      "annotation",
    ]);
  });

  it("unstacks slides into a horizontal deck row with canonical slide sizing", () => {
    const unstackedSlides = arrangeSlidesAsDeckRow({
      slides: [originSlide, { ...originSlide, id: "data" }],
      origin: { x: -480, y: -270 },
    });

    expect(unstackedSlides.map(({ id, x, y, width, height }) => ({ id, x, y, width, height }))).toEqual([
      { id: "origin", x: -480, y: -270, width: 960, height: 540 },
      { id: "data", x: 800, y: -270, width: 960, height: 540 },
    ]);
    expect(DECK_ROW_GAP).toBe(CANVAS_SLIDE_SIZE.width / 3);
  });

  it("keeps composed decks in independent stacks and expansion lanes", () => {
    const slides: SlideDefinition[] = [
      { ...originSlide, id: "a-1", deckId: "a" },
      { ...originSlide, id: "a-2", deckId: "a" },
      { ...originSlide, id: "b-1", deckId: "b" },
      { ...originSlide, id: "b-2", deckId: "b" },
    ];
    const stacks = arrangeSlidesAsDeckStacks({ slides, leadSlideId: "a-2" });

    expect(stacks.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: "a-1", x: 28, y: 22 },
      { id: "a-2", x: 0, y: 0 },
      { id: "b-1", x: 0, y: 1500 },
      { id: "b-2", x: 28, y: 1522 },
    ]);

    const rows = arrangeSlidesAsDeckRows({ slides: stacks });

    expect(rows.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: "a-1", x: 0, y: 0 },
      { id: "a-2", x: 1280, y: 0 },
      { id: "b-1", x: 0, y: 860 },
      { id: "b-2", x: 1280, y: 860 },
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
});
