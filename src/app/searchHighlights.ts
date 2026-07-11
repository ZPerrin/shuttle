const HIGHLIGHT_NAME = "shuttle-search-match";

type HighlightRegistry = {
  delete(name: string): boolean;
  set(name: string, highlight: unknown): unknown;
};

function highlightRegistry(): HighlightRegistry | undefined {
  const css = globalThis.CSS as (typeof CSS & { highlights?: HighlightRegistry }) | undefined;

  return css?.highlights;
}

function highlightApi() {
  const registry = highlightRegistry();
  const HighlightConstructor = (globalThis as typeof globalThis & {
    Highlight?: new (...ranges: Range[]) => unknown;
  }).Highlight;

  return registry && HighlightConstructor
    ? { registry, HighlightConstructor }
    : null;
}

export function searchNeedles(query: string): string[] {
  return [...new Set(query.trim().toLowerCase().split(/\s+/).filter(Boolean))];
}

export function clearSearchHighlights(): void {
  // Deletion only needs the registry. Do not gate cleanup on the Highlight
  // constructor: some browser contexts expose one without the other.
  highlightRegistry()?.delete(HIGHLIGHT_NAME);
}

export function syncSearchHighlights(sceneId: string | undefined, query: string): void {
  const api = highlightApi();

  if (!api) {
    return;
  }

  clearSearchHighlights();
  const needles = searchNeedles(query);

  if (!sceneId || needles.length === 0) {
    return;
  }

  const sceneNode = Array.from(document.querySelectorAll<HTMLElement>("[data-scene-id]"))
    .find((node) => node.dataset.sceneId === sceneId);

  if (!sceneNode) {
    return;
  }

  const walker = document.createTreeWalker(sceneNode, NodeFilter.SHOW_TEXT);
  const ranges: Range[] = [];
  let textNode = walker.nextNode();

  while (textNode) {
    const parent = textNode.parentElement;
    const text = textNode.textContent ?? "";
    const lowerText = text.toLowerCase();

    if (!parent?.closest("script, style, input, textarea, select, option")) {
      for (const needle of needles) {
        let start = 0;

        while ((start = lowerText.indexOf(needle, start)) >= 0) {
          const range = document.createRange();
          range.setStart(textNode, start);
          range.setEnd(textNode, start + needle.length);
          ranges.push(range);
          start += needle.length;
        }
      }
    }

    textNode = walker.nextNode();
  }

  if (ranges.length > 0) {
    api.registry.set(HIGHLIGHT_NAME, new api.HighlightConstructor(...ranges));
  }
}
