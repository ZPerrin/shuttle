import { afterEach, describe, expect, it, vi } from "vitest";
import { clearSearchHighlights, searchNeedles, syncSearchHighlights } from "./searchHighlights";

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("searchNeedles", () => {
  it("normalizes and deduplicates the words highlighted by global search", () => {
    expect(searchNeedles("  Custom PROPERTY custom ")).toEqual(["custom", "property"]);
  });

  it("removes the previous highlight when a new query has no visible match", () => {
    const highlights = new Map<string, unknown>();
    class TestHighlight {
      constructor(..._ranges: Range[]) {}
    }

    vi.stubGlobal("CSS", { highlights });
    vi.stubGlobal("Highlight", TestHighlight);
    document.body.innerHTML = '<article data-slide-id="slide-a">A visible program</article>';

    syncSearchHighlights("slide-a", "program");
    expect(highlights.has("shuttle-search-match")).toBe(true);

    syncSearchHighlights("slide-a", "missing");
    expect(highlights.has("shuttle-search-match")).toBe(false);
  });

  it("clears the registry even when the Highlight constructor is unavailable", () => {
    const highlights = new Map<string, unknown>([["shuttle-search-match", {}]]);
    vi.stubGlobal("CSS", { highlights });
    vi.stubGlobal("Highlight", undefined);

    clearSearchHighlights();

    expect(highlights.has("shuttle-search-match")).toBe(false);
  });
});
