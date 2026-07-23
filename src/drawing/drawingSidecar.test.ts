// src/drawing/drawingSidecar.test.ts
import { describe, expect, it } from "vitest";
import { parseDeckDrawing, validateDeckDrawing } from "./drawingSidecar";

const validDrawing = {
  version: 1,
  scene: { type: "excalidraw", version: 2, elements: [{ id: "a" }] },
  bindings: { a: { slideIds: ["slide-1", "slide-2"] } },
};

describe("validateDeckDrawing", () => {
  it("accepts a valid drawing", () => {
    expect(validateDeckDrawing(validDrawing)).toBeNull();
  });

  it("accepts empty bindings", () => {
    expect(validateDeckDrawing({ ...validDrawing, bindings: {} })).toBeNull();
  });

  it("rejects a non-object", () => {
    expect(validateDeckDrawing(null)).toBe("not an object");
  });

  it("rejects a wrong version", () => {
    expect(validateDeckDrawing({ ...validDrawing, version: 2 })).toBe("unsupported version");
  });

  it("rejects a scene without an elements array", () => {
    expect(validateDeckDrawing({ ...validDrawing, scene: { elements: "nope" } })).toBe(
      "scene must have an elements array",
    );
  });

  it("rejects a binding without a slideIds string array", () => {
    expect(
      validateDeckDrawing({ ...validDrawing, bindings: { a: { slideIds: [1] } } }),
    ).toBe('binding "a" must have slideIds: string[]');
  });
});

describe("parseDeckDrawing", () => {
  it("returns the typed drawing when valid", () => {
    expect(parseDeckDrawing(validDrawing).bindings.a.slideIds).toEqual(["slide-1", "slide-2"]);
  });

  it("throws with the reason when invalid", () => {
    expect(() => parseDeckDrawing({})).toThrow(/invalid deck drawing/);
  });
});
