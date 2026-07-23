// src/drawing/stampDrawingSvg.ts
import type { DrawingBindings } from "./drawingSidecar";

/**
 * Minimal shape of an Excalidraw element needed to reconstruct export paint
 * order and to size a bound group's hit surface. A labeled shape is two
 * elements: the container (whose `boundElements` lists its bound text/arrow
 * ids) and the text (whose `containerId` points back at the container).
 */
export type StampElement = {
  id: string;
  width: number;
  height: number;
  containerId?: string | null;
  boundElements?: readonly { id: string; type: string }[] | null;
};

/**
 * Stamp exportToSvg output so every element's <g> is addressable and bound
 * groups are CSS/JS-targetable. Runs in the authoring browser at save time;
 * the stamped result is committed, so an upstream structure change breaks
 * here — loudly, dev-side — never in a shipped artifact.
 *
 * exportToSvg does NOT paint in scene z-order: a bound text is skipped at
 * its own z slot and painted immediately after its container instead. So
 * ids are re-derived into export paint order before being zipped against
 * the top-level <g>s.
 */
export function stampDrawingSvg(
  svgMarkup: string,
  elements: readonly StampElement[],
  bindings: DrawingBindings,
): string {
  const doc = new DOMParser().parseFromString(svgMarkup, "image/svg+xml");
  const svg = doc.documentElement;
  // Spike-confirmed (Task 1): one top-level <g> per non-deleted element,
  // in export paint order; metadata/defs/background nodes are not <g>.
  const groups = Array.from(svg.children).filter((node) => node.tagName === "g");

  const byId = new Map(elements.map((element) => [element.id, element]));

  // Walk in scene (z) order, but reorder onto export paint order: bound
  // texts don't occupy their own z slot — they paint right after their
  // container, so skip them here and emit them when their container is
  // visited instead.
  const exportOrderIds: string[] = [];
  for (const element of elements) {
    if (element.containerId) continue;
    exportOrderIds.push(element.id);
    for (const bound of element.boundElements ?? []) {
      if (bound.type === "text" && byId.has(bound.id)) {
        exportOrderIds.push(bound.id);
      }
    }
  }

  if (exportOrderIds.length !== elements.length) {
    const emitted = new Set(exportOrderIds);
    const leftover = elements.map((element) => element.id).filter((id) => !emitted.has(id));
    throw new Error(
      `stampDrawingSvg: could not place element(s) in export paint order: ${leftover.join(
        ", ",
      )} — bound text whose container is missing?`,
    );
  }

  if (groups.length !== exportOrderIds.length) {
    throw new Error(
      `stampDrawingSvg: group/element mismatch (${groups.length} groups, ${exportOrderIds.length} elements) — Excalidraw export structure changed?`,
    );
  }

  groups.forEach((group, index) => {
    const elementId = exportOrderIds[index];
    group.setAttribute("data-element-id", elementId);
    const binding = bindings[elementId];
    if (binding && binding.slideIds.length > 0) {
      group.setAttribute("data-bound-slides", binding.slideIds.join(" "));

      // A CSS transform on this group would REPLACE its positioning
      // transform attribute (translate/rotate) and teleport the shape —
      // measured live, see DiagramSlide.css. So the group's original
      // artwork is moved into an inner <g data-content=""> wrapper that
      // carries no transform attribute: CSS can animate that wrapper
      // freely in the group's local space without touching positioning.
      const content = doc.createElementNS("http://www.w3.org/2000/svg", "g");
      content.setAttribute("data-content", "");
      while (group.firstChild) {
        content.appendChild(group.firstChild);
      }
      group.appendChild(content);

      // Transparent-fill shapes render as open stroke paths; SVG's default
      // pointer-events (visiblePainted) leaves the interior unclickable.
      // Give every bound group a full-bbox hit surface so interior
      // clicks/hovers resolve via closest("[data-bound-slides]"). It stays
      // a direct child of the group, outside the animated wrapper, so the
      // hit target never moves under the cursor mid-hover.
      const element = byId.get(elementId);
      if (element) {
        const hit = doc.createElementNS("http://www.w3.org/2000/svg", "rect");
        hit.setAttribute("x", "0");
        hit.setAttribute("y", "0");
        hit.setAttribute("width", String(element.width));
        hit.setAttribute("height", String(element.height));
        hit.setAttribute("fill", "none");
        hit.setAttribute("pointer-events", "all");
        hit.setAttribute("data-hit-surface", "");
        group.appendChild(hit);
      }
    }
  });

  return new XMLSerializer().serializeToString(svg);
}
