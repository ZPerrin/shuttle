import { describe, expect, it } from "vitest";
import { CANVAS_SLIDE_SIZE } from "../canvas/deckLayout";
import {
  createSlideAtPoint,
  DEFAULT_OVERVIEW_SCALE,
  drilldownCommandOverride,
  postStampAddress,
  reconcileDrilldownOnPatch,
} from "./CanvasScene";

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
      `?slide=scratch-deck-slide&layout=stack&scale=${DEFAULT_OVERVIEW_SCALE}`,
    );
  });

  it("never resolves to the retired ?draw= route", () => {
    expect(postStampAddress({ slideId: "diagram-deck-slide" })).not.toContain("draw=");
  });
});

// The collision a drill-down run creates with keys the general keymap
// already binds: X (surface.export) and Escape (surface.dismiss) both mean
// "pop out of the run" while one is active, and the arrows mean "walk the
// run" instead of their ordinary deck-nav meaning. `dispatchCommand` checks
// this override before its own switch, so the run wins every time.
describe("drilldownCommandOverride", () => {
  it("leaves X (surface.export) alone — a run does not claim the export key", () => {
    expect(drilldownCommandOverride("surface.export")).toBeNull();
  });

  it("Escape (surface.dismiss) exits the run instead of its ordinary peel", () => {
    expect(drilldownCommandOverride("surface.dismiss")).toEqual({ kind: "exit" });
  });

  it("arrow keys walk the run instead of the deck cursor/route", () => {
    expect(drilldownCommandOverride("nav.right")).toEqual({ kind: "walk", delta: 1 });
    expect(drilldownCommandOverride("nav.left")).toEqual({ kind: "walk", delta: -1 });
  });

  // P6 review defect 3: ArrowUp/ArrowDown used to fall through to their
  // ordinary vertical-neighbor-deck navigation mid-run (presenting a
  // FOREIGN deck's slide while the run stayed alive underneath) — the
  // artifact host's own switch already left them inert, and this brings
  // the dev host's general keymap into agreement instead of leaking past
  // the drill-down override.
  it("blocks ArrowUp/ArrowDown instead of navigating to a neighbor deck", () => {
    expect(drilldownCommandOverride("nav.up")).toEqual({ kind: "block" });
    expect(drilldownCommandOverride("nav.down")).toEqual({ kind: "block" });
  });

  it("leaves every other command alone", () => {
    expect(drilldownCommandOverride("zoom.in")).toBeNull();
    expect(drilldownCommandOverride("surface.search")).toBeNull();
    expect(drilldownCommandOverride("deck.expand.toggle")).toBeNull();
  });
});

// P6 review defect 2: a run used to outlive the presentation it lived in —
// `[`, `0`, and `s` all patched `presentedSlideId: null` without clearing
// `drilldown`, so the corridor stayed alive behind a dismissed
// presentation and hijacked the next arrow key. `patchSubject` runs every
// subject write through this one reconciliation instead of special-casing
// each command.
describe("reconcileDrilldownOnPatch", () => {
  it("clears drilldown when a patch un-presents without saying anything about the run", () => {
    expect(reconcileDrilldownOnPatch({ presentedSlideId: null })).toEqual({
      presentedSlideId: null,
      drilldown: null,
    });
  });

  it("clears drilldown when a patch presents a DIFFERENT slide without saying anything about the run", () => {
    expect(reconcileDrilldownOnPatch({ presentedSlideId: "some-slide" })).toEqual({
      presentedSlideId: "some-slide",
      drilldown: null,
    });
  });

  it("leaves a patch alone when it explicitly specifies drilldown — the run's own bookkeeping", () => {
    const runPatch = { drilldown: { runSlideIds: ["a"], index: 0, returnSlideId: "diagram", returnToPresentation: true } };

    expect(reconcileDrilldownOnPatch(runPatch)).toBe(runPatch);
  });

  it("leaves a patch alone when it doesn't touch presentedSlideId at all", () => {
    const patch = { hoveredDeckId: "some-deck" };

    expect(reconcileDrilldownOnPatch(patch)).toBe(patch);
  });
});
