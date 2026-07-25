// Which decks already carry a drawing sidecar — a build-time fact, read off
// the glob KEYS only (no eager load: the Create surface needs the path set,
// not the scenes). One drawing per deck, so this is what hides the diagram
// template for an already-drawn target; the scaffold endpoint's 409 stays the
// backstop for anything this client-side view is stale about.
const drawingModules = import.meta.glob("../../../decks/*/deck.drawing.json");

/** Deck folders named by a set of drawing-sidecar paths (registry's folder idiom). */
export function drawnDeckIdsFrom(paths: string[]): Set<string> {
  const ids = new Set<string>();

  for (const candidate of paths) {
    const match = candidate.match(/\/decks\/([^/]+)\//);

    if (match) {
      ids.add(match[1]);
    }
  }

  return ids;
}

const drawnDeckIds = drawnDeckIdsFrom(Object.keys(drawingModules));

export function deckHasDrawing(deckId: string): boolean {
  return drawnDeckIds.has(deckId);
}
