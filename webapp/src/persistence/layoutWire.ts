// src/persistence/layoutWire.ts
//
// Browser-safe wire contract for the deck-layout write-back subsystem: just
// the dev-server endpoint constant, importable by both
// `src/build/deckLayoutDevPlugin.ts` (the plugin) and
// `src/persistence/deckWriteBack.ts` (the browser client) — the pattern the
// drawing subsystem (`src/drawing/drawingSidecar.ts`) and the export
// subsystem (`src/persistence/exportWire.ts`) already established. Not a
// home for `layoutSidecar.ts`'s own exports: that module carries type
// imports (Deck, SlideDefinition, ViewportFrame) the node-only build project
// doesn't otherwise need to compile.

export const DECK_LAYOUT_ENDPOINT = "/__shuttle/deck-layout";
