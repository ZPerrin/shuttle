import type { Deck, DeckContent, DeckMeta } from "./types";

const FALLBACK_DECK_ID = "demo";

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

function folderFromPath(path: string): string {
  const match = path.match(/\/decks\/([^/]+)\//);

  if (!match) {
    throw new Error(`Cannot derive a deck folder from path: ${path}`);
  }

  return match[1];
}

function buildDecks(): Record<string, Deck> {
  const decks: Record<string, Deck> = {};

  for (const [path, module] of Object.entries(metaModules)) {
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

    const contentEntry = Object.entries(contentModules).find(
      ([contentPath]) => folderFromPath(contentPath) === folder,
    );

    if (!contentEntry) {
      throw new Error(`Deck "${meta.id}" is missing an index.ts`);
    }

    decks[meta.id] = { ...meta, ...contentEntry[1].default };
  }

  return decks;
}

const decks = buildDecks();

export const deckCatalog: DeckMeta[] = Object.values(decks).map(
  ({ scenes: _scenes, cameraTargets: _cameraTargets, route: _route, ...meta }) => meta,
);

export function getDeck(id: string): Deck | undefined {
  return decks[id];
}

export function getRegisteredDecks(): Deck[] {
  return Object.values(decks);
}

export function resolveActiveDeckId(search: string): string {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const requested = params.get("deck");

  if (requested && decks[requested]) {
    return requested;
  }

  return decks[DEFAULT_DECK_ID] ? DEFAULT_DECK_ID : Object.keys(decks)[0];
}
