import { describe, expect, it } from "vitest";
import { drilldownKeyAction, startDrilldownRun, stepDrilldownRun } from "./drilldownRun";

describe("startDrilldownRun", () => {
  it("starts at the first slide of a non-empty run", () => {
    expect(startDrilldownRun(["a", "b", "c"])).toEqual({
      runSlideIds: ["a", "b", "c"],
      index: 0,
    });
  });

  it("returns null for an empty run — nothing to traverse", () => {
    expect(startDrilldownRun([])).toBeNull();
  });
});

describe("stepDrilldownRun", () => {
  it("moves forward within the run", () => {
    const state = { runSlideIds: ["a", "b", "c"], index: 0 };
    expect(stepDrilldownRun(state, 1)).toEqual({ kind: "move", index: 1 });
  });

  it("moves backward within the run", () => {
    const state = { runSlideIds: ["a", "b", "c"], index: 2 };
    expect(stepDrilldownRun(state, -1)).toEqual({ kind: "move", index: 1 });
  });

  it("exits stepping forward past the last slide", () => {
    const state = { runSlideIds: ["a", "b", "c"], index: 2 };
    expect(stepDrilldownRun(state, 1)).toEqual({ kind: "exit" });
  });

  it("exits stepping backward past the first slide", () => {
    const state = { runSlideIds: ["a", "b", "c"], index: 0 };
    expect(stepDrilldownRun(state, -1)).toEqual({ kind: "exit" });
  });

  it("exits in either direction for a single-slide run", () => {
    const state = { runSlideIds: ["only"], index: 0 };
    expect(stepDrilldownRun(state, 1)).toEqual({ kind: "exit" });
    expect(stepDrilldownRun(state, -1)).toEqual({ kind: "exit" });
  });

  it("a run of two exits forward from the last index and backward from the first", () => {
    const state = { runSlideIds: ["a", "b"], index: 1 };
    expect(stepDrilldownRun(state, 1)).toEqual({ kind: "exit" });
    expect(stepDrilldownRun({ ...state, index: 0 }, -1)).toEqual({ kind: "exit" });
  });
});

// The one key-to-action table both hosts drive off (P6 review: the mapping
// was triplicated across CanvasScene's local switch, drilldownCommandOverride,
// and PresentationApp's own switch, and the two hosts drifted — ArrowUp/Down
// disagreed). Pinning it here means a host can only get it wrong by not
// calling this function.
describe("drilldownKeyAction", () => {
  it("walks forward on ArrowRight and PageDown", () => {
    expect(drilldownKeyAction("ArrowRight", false)).toEqual({ kind: "walk", delta: 1 });
    expect(drilldownKeyAction("PageDown", false)).toEqual({ kind: "walk", delta: 1 });
  });

  it("walks backward on ArrowLeft and PageUp", () => {
    expect(drilldownKeyAction("ArrowLeft", false)).toEqual({ kind: "walk", delta: -1 });
    expect(drilldownKeyAction("PageUp", false)).toEqual({ kind: "walk", delta: -1 });
  });

  it("walks forward on Space, backward on Shift+Space", () => {
    expect(drilldownKeyAction(" ", false)).toEqual({ kind: "walk", delta: 1 });
    expect(drilldownKeyAction(" ", true)).toEqual({ kind: "walk", delta: -1 });
  });

  it("exits on Escape, and leaves X to the export palette", () => {
    expect(drilldownKeyAction("Escape", false)).toEqual({ kind: "exit" });
    // X exited too, once, from a misheard dictation of the contract. It is
    // the export key everywhere else and a corridor does not claim it.
    expect(drilldownKeyAction("x", false)).toBeNull();
    expect(drilldownKeyAction("X", false)).toBeNull();
  });

  it("blocks Home and End instead of jumping to either end", () => {
    expect(drilldownKeyAction("Home", false)).toEqual({ kind: "block" });
    expect(drilldownKeyAction("End", false)).toEqual({ kind: "block" });
  });

  it("blocks ArrowUp and ArrowDown — a corridor has no vertical nav", () => {
    expect(drilldownKeyAction("ArrowUp", false)).toEqual({ kind: "block" });
    expect(drilldownKeyAction("ArrowDown", false)).toEqual({ kind: "block" });
  });

  it("is null for a key with no run meaning", () => {
    expect(drilldownKeyAction("a", false)).toBeNull();
    expect(drilldownKeyAction("Tab", false)).toBeNull();
  });
});
