import { applyDeckLayout } from "../persistence/layoutSidecar";
import type { Deck, DeckContent, DeckMeta } from "./types";

const FALLBACK_DECK_ID = "clockwork";

// The vertical deck stack, top-to-bottom, in the canvas scene. Arrangement is
// a canvas-scene concern rather than deck-authored identity (see
// composeCanvasScene), so the running order lives here, not in each deck's
// meta. A deck absent from this list trails after the named ones in discovery
// (alphabetical) order, so adding a deck never silently drops it from the canvas.
const CANVAS_DECK_ORDER = [
  "clockwork",
  "service-overview",
  "drawn-overview",
  "spectra",
  "the-lab",
  "freight",
];

function byCanvasOrder(a: Deck, b: Deck): number {
  const rank = (id: string) => {
    const index = CANVAS_DECK_ORDER.indexOf(id);
    return index === -1 ? CANVAS_DECK_ORDER.length : index;
  };

  return rank(a.id) - rank(b.id) || a.id.localeCompare(b.id);
}

export const EXPORTED_DECK_ID: string | undefined =
  typeof __SHUTTLE_DECK__ === "string" && __SHUTTLE_DECK__.length > 0
    ? __SHUTTLE_DECK__
    : undefined;

export const DEFAULT_DECK_ID: string =
  typeof __DEFAULT_DECK__ === "string" && __DEFAULT_DECK__.length > 0
    ? __DEFAULT_DECK__
    : FALLBACK_DECK_ID;

const metaModules = import.meta.glob<{ default: DeckMeta }>(
  "../../decks/*/deck.meta.json",
  { eager: true },
);
const contentModules = import.meta.glob<{ default: DeckContent }>(
  "../../decks/*/index.ts",
  { eager: true },
);
const layoutModules = import.meta.glob<{ default: unknown }>(
  "../../decks/*/deck.layout.json",
  { eager: true },
);

function folderFromPath(path: string): string {
  const match = path.match(/\/decks\/([^/]+)\//);

  if (!match) {
    throw new Error(`Cannot derive a deck folder from path: ${path}`);
  }

  return match[1];
}

type ModuleMap<T> = Record<string, { default: T }>;

export function buildDecks(
  metas: ModuleMap<DeckMeta>,
  contents: ModuleMap<DeckContent>,
  layouts: ModuleMap<unknown> = {},
): Record<string, Deck> {
  const decks: Record<string, Deck> = {};

  for (const [path, module] of Object.entries(metas)) {
    const folder = folderFromPath(path);
    const meta = module.default;

    if (!meta || typeof meta.id !== "string" || meta.id.length === 0) {
      throw new Error(`Deck at ${path} is missing a string "id"`);
    }
    if (meta.id !== folder) {
      throw new Error(`Deck id "${meta.id}" does not match its folder "${folder}"`);
    }
    if (decks[meta.id]) {
      throw new Error(`Duplicate deck id "${meta.id}"`);
    }

    const contentEntry = Object.entries(contents).find(
      ([contentPath]) => folderFromPath(contentPath) === folder,
    );

    if (!contentEntry) {
      throw new Error(`Deck "${meta.id}" is missing an index.ts`);
    }

    const layoutEntry = Object.entries(layouts).find(
      ([layoutPath]) => folderFromPath(layoutPath) === folder,
    );
    const authored: Deck = { ...meta, ...contentEntry[1].default };

    decks[meta.id] = layoutEntry ? applyDeckLayout(authored, layoutEntry[1].default) : authored;
  }

  return decks;
}

// Sidecars are local composition state, not shipped deck content; the unit
// suite asserts authored behavior, so a sidecar left by a dev session must
// not leak into it. Merge coverage lives in the fixture-driven tests.
const decks = buildDecks(
  metaModules,
  contentModules,
  import.meta.env.VITEST ? {} : layoutModules,
);

export const deckCatalog: DeckMeta[] = Object.values(decks)
  .sort(byCanvasOrder)
  .map(({ slides: _slides, viewportTargets: _viewportTargets, slideRoute: _route, ...meta }) => meta);

export function getDeck(id: string): Deck | undefined {
  return decks[id];
}

export function getRegisteredDecks(): Deck[] {
  return Object.values(decks).sort(byCanvasOrder);
}

export function resolveActiveDeckId(search: string): string {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const requested = params.get("deck");

  if (requested && decks[requested]) {
    return requested;
  }

  return decks[DEFAULT_DECK_ID] ? DEFAULT_DECK_ID : Object.keys(decks)[0];
}
