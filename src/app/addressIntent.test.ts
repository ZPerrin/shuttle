import { describe, expect, it } from "vitest";
import { resolveAddressIntent } from "./addressIntent";

const context = {
  slides: [
    { id: "a1", deckId: "alpha" },
    { id: "a2", deckId: "alpha" },
    { id: "b1", deckId: "beta" },
  ],
  framesById: new Map([["f1", { id: "f1", slideId: "a2" }]]),
  routeFrameIds: ["f1"],
  activeSlideId: "a1",
};

describe("resolveAddressIntent", () => {
  it("slide-only yields a slide focus", () => {
    const intent = resolveAddressIntent({ slideId: "b1" }, context);
    expect(intent.viewportAction).toEqual({ kind: "slide", slideId: "b1", scale: undefined });
    expect(intent.subjectPatch).toEqual({ slideId: "b1", sourceDeckId: "beta" });
  });

  it("a slide address without a frame explicitly clears the frame", () => {
    const patch = resolveAddressIntent({ slideId: "b1" }, context).subjectPatch;
    expect("frameId" in patch).toBe(true);
    expect(patch.frameId).toBeUndefined();
  });

  it("slide beats coordinates", () => {
    const intent = resolveAddressIntent({ slideId: "b1", x: 10, y: 20, scale: 2 }, context);
    expect(intent.viewportAction).toEqual({ kind: "slide", slideId: "b1", scale: 2 });
  });

  it("frame beats slide and coordinates, carries route index", () => {
    const intent = resolveAddressIntent({ frameId: "f1", slideId: "b1", x: 1 }, context);
    expect(intent.viewportAction).toEqual({ kind: "frame", frameId: "f1", scale: undefined });
    expect(intent.subjectPatch).toEqual({
      slideId: "a2",
      sourceDeckId: "alpha",
      frameId: "f1",
      routeIndex: 0,
    });
  });

  it("coordinates-only restores the raw viewport", () => {
    expect(resolveAddressIntent({ x: 10, y: 20, scale: 0.5 }, context).viewportAction).toEqual({
      kind: "coordinates",
      x: 10,
      y: 20,
      scale: 0.5,
    });
  });

  it("unknown slide and frame ids fall through to none", () => {
    const intent = resolveAddressIntent({ slideId: "ghost", frameId: "phantom" }, context);
    expect(intent.viewportAction).toEqual({ kind: "none" });
    expect(intent.subjectPatch).toEqual({});
  });

  it("presentation view resolves its slide, falling back to the active slide", () => {
    expect(
      resolveAddressIntent({ viewMode: "presentation", slideId: "b1" }, context).presentedSlideId,
    ).toBe("b1");
    expect(
      resolveAddressIntent({ viewMode: "presentation" }, context).presentedSlideId,
    ).toBe("a1");
  });

  it("layout passes through", () => {
    expect(resolveAddressIntent({ deckLayoutMode: "unstacked" }, context).deckLayoutMode).toBe(
      "unstacked",
    );
  });
});
