import type { Plugin } from "vite";

const DECK_ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
const DECK_GLOB_SEGMENT = "decks/*/";

/**
 * Narrow the registry's all-decks `import.meta.glob` literals to a single
 * deck. Runs before Vite expands the glob, so a deck build's module graph
 * never contains the other decks — `__SHUTTLE_DECK__` picks what the
 * artifact shows; this makes it also pick what the artifact contains.
 */
export function scopeDeckGlobs(code: string, deckId: string): string | null {
  if (!DECK_ID_PATTERN.test(deckId)) {
    throw new Error(`Cannot scope deck globs to invalid deck id "${deckId}"`);
  }

  if (!code.includes(DECK_GLOB_SEGMENT)) {
    return null;
  }

  return code.replaceAll(DECK_GLOB_SEGMENT, `decks/${deckId}/`);
}

/** Build-time module scoping for `SHUTTLE_DECK` exports. */
export function deckScopePlugin(deckId: string): Plugin {
  return {
    name: "shuttle:deck-scope",
    enforce: "pre",
    apply: "build",
    transform(code, id) {
      if (!/\.tsx?$/.test(id)) {
        return null;
      }

      const scoped = scopeDeckGlobs(code, deckId);

      return scoped === null ? null : { code: scoped };
    },
  };
}
