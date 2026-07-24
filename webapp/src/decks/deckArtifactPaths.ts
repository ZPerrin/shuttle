// Single home for the deck-export path/id conventions that were declared
// independently in `registry.ts`, `exportConfig.ts`, `scripts/export-deck.mjs`,
// and `deckExportDevPlugin.ts`.

/** The deck that ships when no deck id is specified (CLI default, `__DEFAULT_DECK__` fallback). */
export const FALLBACK_DECK_ID = "clockwork";

/** The build output directory for one deck's exported artifact, relative to the webapp/ cwd (dist/ lives at the repo root, one level up). */
export function deckOutDir(deckId: string): string {
  return `../dist/decks/${deckId}`;
}

/** The exported single-file artifact's path, relative to the webapp/ cwd. */
export function deckArtifactPath(deckId: string): string {
  return `${deckOutDir(deckId)}/index.html`;
}
