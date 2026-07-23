// src/drawing/stampDrawingSvg.ts
import type { DrawingBindings } from "./drawingSidecar";

/**
 * Stamp exportToSvg output so every element's <g> is addressable and bound
 * groups are CSS/JS-targetable. Runs in the authoring browser at save time;
 * the stamped result is committed, so an upstream structure change breaks
 * here — loudly, dev-side — never in a shipped artifact.
 */
export function stampDrawingSvg(
  svgMarkup: string,
  elementIds: string[],
  bindings: DrawingBindings,
): string {
  const doc = new DOMParser().parseFromString(svgMarkup, "image/svg+xml");
  const svg = doc.documentElement;
  // Spike-confirmed (Task 1): one top-level <g> per non-deleted element,
  // in scene order; metadata/defs/background nodes are not <g>.
  const groups = Array.from(svg.children).filter((node) => node.tagName === "g");

  if (groups.length !== elementIds.length) {
    throw new Error(
      `stampDrawingSvg: group/element mismatch (${groups.length} groups, ${elementIds.length} elements) — Excalidraw export structure changed?`,
    );
  }

  groups.forEach((group, index) => {
    const elementId = elementIds[index];
    group.setAttribute("data-element-id", elementId);
    const binding = bindings[elementId];
    if (binding && binding.slideIds.length > 0) {
      group.setAttribute("data-bound-slides", binding.slideIds.join(" "));
    }
  });

  return new XMLSerializer().serializeToString(svg);
}
