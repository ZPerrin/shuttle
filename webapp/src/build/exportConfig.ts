import { deckOutDir, FALLBACK_DECK_ID } from "../decks/deckArtifactPaths";

type DeckBuildOptions = {
  base: string;
  outDir: string;
  isDeckBuild: boolean;
  deckId: string | undefined;
  assetsInlineLimit: number;
  publicDir: string | false;
  define: { __DEFAULT_DECK__: string; __SHUTTLE_DECK__: string; __SHUTTLE_EXPORT_SETTINGS__: string };
};

// The exported artifact is one self-contained file, so deck builds must fold
// every imported asset into a data URI instead of emitting sidecar files.
const INLINE_EVERYTHING = Number.MAX_SAFE_INTEGER;
const VITE_DEFAULT_INLINE_LIMIT = 4096;

export function deckBuildOptions(deckEnv: string | undefined): DeckBuildOptions {
  const deck = deckEnv && deckEnv.length > 0 ? deckEnv : undefined;

  return {
    base: deck ? "./" : "/",
    outDir: deck ? deckOutDir(deck) : "../dist",
    isDeckBuild: Boolean(deck),
    deckId: deck,
    assetsInlineLimit: deck ? INLINE_EVERYTHING : VITE_DEFAULT_INLINE_LIMIT,
    // The artifact is one file: brand/public assets ride index.html as data
    // URIs (the favicon link), so deck builds must not copy public/ beside it.
    publicDir: deck ? (false as const) : "public",
    define: {
      __DEFAULT_DECK__: JSON.stringify(deck ?? FALLBACK_DECK_ID),
      __SHUTTLE_DECK__: JSON.stringify(deck ?? null),
      // The deck-transcode plugin overrides this with the baked settings and
      // master weights; default null so non-deck builds define it harmlessly.
      __SHUTTLE_EXPORT_SETTINGS__: "null",
    },
  };
}
