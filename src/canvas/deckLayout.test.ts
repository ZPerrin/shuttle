import { describe, expect, it } from "vitest";
import type { SlideDefinition } from "../slides/types";
import {
  arrangeSlidesAsDeckRow,
  arrangeSlidesAsDeckStack,
  CANVAS_SLIDE_SIZE,
  stackOrderFromLead,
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
    expect(stackOrderFromLead(slides, "media")).toEqual([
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
});
