import { describe, expect, it, vi, afterEach } from "vitest";
import { isTextEntryTarget, prefersReducedMotion, stopPropagation } from "./dom";

describe("isTextEntryTarget", () => {
  it("is true for inputs, textareas, selects, and contenteditable elements", () => {
    expect(isTextEntryTarget(document.createElement("input"))).toBe(true);
    expect(isTextEntryTarget(document.createElement("textarea"))).toBe(true);
    expect(isTextEntryTarget(document.createElement("select"))).toBe(true);

    const editable = document.createElement("div");
    Object.defineProperty(editable, "isContentEditable", { value: true });
    expect(isTextEntryTarget(editable)).toBe(true);
  });

  it("is false for plain elements, null, and non-HTMLElement targets", () => {
    expect(isTextEntryTarget(document.createElement("div"))).toBe(false);
    expect(isTextEntryTarget(null)).toBe(false);
    expect(isTextEntryTarget({} as EventTarget)).toBe(false);
  });
});

describe("prefersReducedMotion", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads window.matchMedia's reduced-motion query", () => {
    const matchMedia = vi.fn((query: string) => ({ matches: query.includes("reduce") }));
    vi.stubGlobal("matchMedia", matchMedia);
    expect(prefersReducedMotion()).toBe(true);
    expect(matchMedia).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)");
  });

  it("is false when the query doesn't match", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: !query.includes("reduce") }));
    expect(prefersReducedMotion()).toBe(false);
  });
});

describe("stopPropagation", () => {
  it("calls stopPropagation on the given event", () => {
    const event = { stopPropagation: vi.fn() };
    stopPropagation(event);
    expect(event.stopPropagation).toHaveBeenCalledOnce();
  });
});
