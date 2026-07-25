import { describe, expect, it } from "vitest";
import { CANVAS_SLIDE_SIZE } from "../canvas/deckLayout";
import { createSlideAtPoint, DEFAULT_OVERVIEW_SCALE, postStampAddress } from "./CanvasScene";

// `createSlideAtPoint` was folded in from `deckLayout.ts` (review C5 — slide
// minting is its own concept from per-deck layout and whole-canvas
// arrangement) since `createSlide` in this file was its only caller. This
// pins the behavior the standalone module test previously covered.
describe("createSlideAtPoint", () => {
  it("creates an empty slide centered at the cursor point with a generated id", () => {
    const result = createSlideAtPoint({
      viewport: { x: -100, y: 50, scale: 2 },
      point: { x: 500, y: 300 },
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

    const second = createSlideAtPoint({
      viewport: { x: -100, y: 50, scale: 2 },
      point: { x: 500, y: 300 },
    });

    expect(second.slide.id).not.toBe(result.slide.id);
  });
});

// P5a (ratified): no stamp auto-enters anything, for any template — the
// diagram-deck special case that dove straight into `?draw=<id>` is gone,
// and the ordinary ?slide= case no longer lands at fit scale either.
describe("postStampAddress", () => {
  it("resolves every stamp to the same overview-scale ?slide= address", () => {
    expect(postStampAddress({ slideId: "scratch-deck-slide" })).toBe(
      `?slide=scratch-deck-slide&scale=${DEFAULT_OVERVIEW_SCALE}`,
    );
  });

  it("never resolves to the retired ?draw= route", () => {
    expect(postStampAddress({ slideId: "diagram-deck-slide" })).not.toContain("draw=");
  });
});
