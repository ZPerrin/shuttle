// src/drawing/stampDrawingSvg.test.ts
import { describe, expect, it } from "vitest";
import { stampDrawingSvg, type StampElement } from "./stampDrawingSvg";

// Mirrors the REAL exportToSvg structure: a labeled shape is a container
// element plus a separate bound-text element. Excalidraw's flat z-order
// (getSceneElements) is rectA, rectB, arrowC, textA, textB — but the SVG
// paints each label immediately after its container: rectA, textA, rectB,
// textB, arrowC. Groups carry distinguishing children (path `d` start /
// text content) so tests can locate them without index games.
const svgMarkup =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 300" width="600" height="300">' +
  "<defs></defs>" +
  '<rect x="0" y="0" width="600" height="300" fill="#fff"></rect>' +
  '<g stroke="#000"><path d="M10 10 L110 10 L110 60 L10 60 Z"></path></g>' +
  '<g><text x="15" y="30">Label A</text></g>' +
  '<g stroke="#000"><path d="M200 10 L540 10 L540 160 L200 160 Z"></path></g>' +
  '<g><text x="205" y="30">Label B</text></g>' +
  '<g stroke="#000"><path d="M400 200 L480 220"></path></g>' +
  "</svg>";

// Scene z-order (getSceneElements): rectA, rectB, arrowC, textA, textB.
const baseElements: StampElement[] = [
  { id: "rectA", width: 100, height: 50, containerId: null, boundElements: [{ id: "textA", type: "text" }] },
  { id: "rectB", width: 340, height: 150, containerId: null, boundElements: [{ id: "textB", type: "text" }] },
  { id: "arrowC", width: 80, height: 20, containerId: null, boundElements: null },
  { id: "textA", width: 90, height: 20, containerId: "rectA", boundElements: null },
  { id: "textB", width: 90, height: 20, containerId: "rectB", boundElements: null },
];

function parseGroups(markup: string): Element[] {
  const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
  return Array.from(doc.documentElement.children).filter((node) => node.tagName === "g");
}

describe("stampDrawingSvg", () => {
  it("stamps ids in export paint order, not z-order", () => {
    const stamped = stampDrawingSvg(svgMarkup, baseElements, {});
    const groups = parseGroups(stamped);

    const rectAGroup = groups.find((g) => g.querySelector('path[d^="M10 "]'));
    const textAGroup = groups.find((g) => g.textContent?.includes("Label A"));
    const arrowGroup = groups.find((g) => g.querySelector('path[d^="M400 "]'));

    expect(rectAGroup?.getAttribute("data-element-id")).toBe("rectA");
    expect(textAGroup?.getAttribute("data-element-id")).toBe("textA");
    expect(arrowGroup?.getAttribute("data-element-id")).toBe("arrowC");
  });

  it("a container's binding lands on the group that paints that container", () => {
    const stamped = stampDrawingSvg(svgMarkup, baseElements, { rectB: { slideIds: ["s1"] } });
    const groups = parseGroups(stamped);

    const rectBGroup = groups.find((g) => g.querySelector('path[d^="M200 "]'));
    expect(rectBGroup?.getAttribute("data-bound-slides")).toBe("s1");

    const textGroups = groups.filter((g) => g.querySelector("text"));
    expect(textGroups.length).toBeGreaterThan(0);
    for (const g of textGroups) {
      expect(g.hasAttribute("data-bound-slides")).toBe(false);
    }
  });

  it("bound groups gain a full-bbox hit surface", () => {
    const stamped = stampDrawingSvg(svgMarkup, baseElements, { rectB: { slideIds: ["s1"] } });
    const groups = parseGroups(stamped);

    const rectBGroup = groups.find((g) => g.querySelector('g[data-content] path[d^="M200 "]'));
    const hit = rectBGroup?.querySelector(":scope > rect[data-hit-surface]");
    expect(hit).toBeTruthy();
    expect(hit?.getAttribute("width")).toBe("340");
    expect(hit?.getAttribute("height")).toBe("150");
    expect(hit?.getAttribute("pointer-events")).toBe("all");
    // Must be a direct child of the bound group — NOT inside [data-content]
    // — so the hit target never moves under the cursor mid-hover, and must
    // paint above the shape's own strokes, else the shape's own path
    // (painted first) would still shadow the hit surface.
    expect(hit?.parentElement).toBe(rectBGroup);
    expect(rectBGroup?.lastElementChild).toBe(hit);

    const unboundGroups = groups.filter((g) => g !== rectBGroup);
    for (const g of unboundGroups) {
      expect(g.querySelector("[data-hit-surface]")).toBeNull();
    }
  });

  it("wraps a bound group's artwork in [data-content], outside which the hit rect sits", () => {
    const stamped = stampDrawingSvg(svgMarkup, baseElements, { rectB: { slideIds: ["s1"] } });
    const groups = parseGroups(stamped);

    const rectBGroup = groups.find((g) => g.querySelector('g[data-content] path[d^="M200 "]'));
    expect(rectBGroup).toBeTruthy();

    const content = rectBGroup?.querySelector(":scope > g[data-content]");
    expect(content).toBeTruthy();
    // The original artwork (path) now lives inside the wrapper.
    expect(content?.querySelector('path[d^="M200 "]')).toBeTruthy();
    // The wrapper is the first child; the hit rect is the second/last,
    // outside the wrapper, as a direct child of the bound group.
    expect(rectBGroup?.firstElementChild).toBe(content);
    expect(content?.contains(rectBGroup!.querySelector("[data-hit-surface]")!)).toBe(false);

    // Unbound groups (no binding, e.g. arrowC) get no wrapper at all.
    const arrowGroup = groups.find((g) => g.querySelector('path[d^="M400 "]'));
    expect(arrowGroup?.querySelector("g[data-content]")).toBeNull();
    expect(arrowGroup?.querySelector('path[d^="M400 "]')?.parentElement).toBe(arrowGroup);
  });

  it("ignores bindings whose element no longer exists", () => {
    const stamped = stampDrawingSvg(svgMarkup, baseElements, { ghost: { slideIds: ["s1"] } });
    expect(stamped).not.toContain("data-bound-slides");
  });

  it("throws on group/element count mismatch so authoring fails loudly", () => {
    expect(() => stampDrawingSvg(svgMarkup, baseElements.slice(0, 2), {})).toThrow(/mismatch/);
  });

  it("leaves non-group children (defs, background rect) unstamped", () => {
    const stamped = stampDrawingSvg(svgMarkup, baseElements, {});
    expect(stamped).toContain("<defs");
    expect(stamped.match(/data-element-id/g)).toHaveLength(5);
  });

  it("throws loudly when a bound text's container is absent", () => {
    const orphanSvg = '<svg xmlns="http://www.w3.org/2000/svg"><g><text>Orphan</text></g></svg>';
    const orphanElements: StampElement[] = [
      { id: "textA", width: 90, height: 20, containerId: "ghost", boundElements: null },
    ];
    expect(() => stampDrawingSvg(orphanSvg, orphanElements, {})).toThrow(/textA/);
  });
});
