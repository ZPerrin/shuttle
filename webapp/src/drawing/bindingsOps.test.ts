// src/drawing/bindingsOps.test.ts
import { describe, expect, it } from "vitest";
import { addBinding, moveBinding, removeBinding, toggleBinding } from "./bindingsOps";
import type { DrawingBindings } from "./drawingSidecar";

describe("toggleBinding", () => {
  it("appends the slide to each selected element's run when absent", () => {
    const bindings: DrawingBindings = { a: { slideIds: ["s1"] } };
    const next = toggleBinding(bindings, ["a", "b"], "s2");
    expect(next).toEqual({ a: { slideIds: ["s1", "s2"] }, b: { slideIds: ["s2"] } });
  });

  it("removes the slide from a run where it's present", () => {
    const bindings: DrawingBindings = { a: { slideIds: ["s1", "s2"] } };
    const next = toggleBinding(bindings, ["a"], "s1");
    expect(next).toEqual({ a: { slideIds: ["s2"] } });
  });

  it("drops the element entirely once its run empties", () => {
    const bindings: DrawingBindings = { a: { slideIds: ["s1"] } };
    const next = toggleBinding(bindings, ["a"], "s1");
    expect(next).toEqual({});
    expect("a" in next).toBe(false);
  });

  it("leaves elements not in selectedIds untouched", () => {
    const bindings: DrawingBindings = { a: { slideIds: ["s1"] }, b: { slideIds: ["s1"] } };
    const next = toggleBinding(bindings, ["a"], "s2");
    expect(next.b).toBe(bindings.b);
  });
});

describe("moveBinding", () => {
  it("swaps adjacent elements when moving later (delta +1)", () => {
    const bindings: DrawingBindings = { a: { slideIds: ["s1", "s2", "s3"] } };
    const next = moveBinding(bindings, "a", "s1", 1);
    expect(next.a.slideIds).toEqual(["s2", "s1", "s3"]);
  });

  it("swaps adjacent elements when moving earlier (delta -1)", () => {
    const bindings: DrawingBindings = { a: { slideIds: ["s1", "s2", "s3"] } };
    const next = moveBinding(bindings, "a", "s3", -1);
    expect(next.a.slideIds).toEqual(["s1", "s3", "s2"]);
  });

  it("is a no-op at the start-of-run boundary", () => {
    const bindings: DrawingBindings = { a: { slideIds: ["s1", "s2"] } };
    const next = moveBinding(bindings, "a", "s1", -1);
    expect(next).toBe(bindings);
  });

  it("is a no-op at the end-of-run boundary", () => {
    const bindings: DrawingBindings = { a: { slideIds: ["s1", "s2"] } };
    const next = moveBinding(bindings, "a", "s2", 1);
    expect(next).toBe(bindings);
  });

  it("is a no-op when the slide isn't in the element's run", () => {
    const bindings: DrawingBindings = { a: { slideIds: ["s1", "s2"] } };
    const next = moveBinding(bindings, "a", "s9", 1);
    expect(next).toBe(bindings);
  });

  it("is a no-op when the element has no run at all", () => {
    const bindings: DrawingBindings = {};
    const next = moveBinding(bindings, "a", "s1", 1);
    expect(next).toBe(bindings);
  });

  it("leaves other elements' entries untouched (same reference)", () => {
    const bindings: DrawingBindings = {
      a: { slideIds: ["s1", "s2"] },
      b: { slideIds: ["s1"] },
    };
    const next = moveBinding(bindings, "a", "s1", 1);
    expect(next.b).toBe(bindings.b);
  });
});

describe("removeBinding", () => {
  it("filters the slide out of the run", () => {
    const bindings: DrawingBindings = { a: { slideIds: ["s1", "s2", "s3"] } };
    const next = removeBinding(bindings, "a", "s2");
    expect(next.a.slideIds).toEqual(["s1", "s3"]);
  });

  it("drops the element entirely once its run empties", () => {
    const bindings: DrawingBindings = { a: { slideIds: ["s1"] } };
    const next = removeBinding(bindings, "a", "s1");
    expect(next).toEqual({});
  });

  it("is a no-op when the element has no run", () => {
    const bindings: DrawingBindings = {};
    const next = removeBinding(bindings, "a", "s1");
    expect(next).toBe(bindings);
  });
});

describe("addBinding", () => {
  it("appends to the end of an existing run", () => {
    const bindings: DrawingBindings = { a: { slideIds: ["s1", "s2"] } };
    const next = addBinding(bindings, "a", "s3");
    expect(next.a.slideIds).toEqual(["s1", "s2", "s3"]);
  });

  it("creates a fresh run for an unbound element", () => {
    const bindings: DrawingBindings = {};
    const next = addBinding(bindings, "a", "s1");
    expect(next).toEqual({ a: { slideIds: ["s1"] } });
  });

  it("is a no-op when the slide is already bound", () => {
    const bindings: DrawingBindings = { a: { slideIds: ["s1"] } };
    const next = addBinding(bindings, "a", "s1");
    expect(next).toBe(bindings);
  });
});
