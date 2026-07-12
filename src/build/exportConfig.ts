export type DeckBuildOptions = {
  base: string;
  outDir: string;
  isDeckBuild: boolean;
  define: { __DEFAULT_DECK__: string; __SHUTTLE_DECK__: string };
};

const FALLBACK_DECK = "demo";

export function deckBuildOptions(deckEnv: string | undefined): DeckBuildOptions {
  const deck = deckEnv && deckEnv.length > 0 ? deckEnv : undefined;

  return {
    base: deck ? "./" : "/",
    outDir: deck ? `dist/decks/${deck}` : "dist",
    isDeckBuild: Boolean(deck),
    define: {
      __DEFAULT_DECK__: JSON.stringify(deck ?? FALLBACK_DECK),
      __SHUTTLE_DECK__: JSON.stringify(deck ?? null),
    },
  };
}
