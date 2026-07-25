import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";
import { viteSingleFile } from "vite-plugin-singlefile";
import { deckDrawingDevPlugin } from "./src/build/deckDrawingDevPlugin";
import { deckDeleteDevPlugin } from "./src/build/deckDeleteDevPlugin";
import { deckExportDevPlugin } from "./src/build/deckExportDevPlugin";
import { deckLayoutDevPlugin } from "./src/build/deckLayoutDevPlugin";
import { deckScaffoldDevPlugin } from "./src/build/deckScaffoldDevPlugin";
import { deckScopePlugin } from "./src/build/deckScopePlugin";
import { deckTranscodePlugin } from "./src/build/deckTranscodePlugin";
import { deckBuildOptions } from "./src/build/exportConfig";

const { base, define, outDir, isDeckBuild, deckId, assetsInlineLimit, publicDir } =
  deckBuildOptions(process.env.SHUTTLE_DECK);

export default defineConfig({
  plugins: [
    react(),
    deckLayoutDevPlugin(),
    deckScaffoldDevPlugin(),
    deckDeleteDevPlugin(),
    deckDrawingDevPlugin(),
    deckExportDevPlugin(),
    ...(isDeckBuild && deckId
      ? [deckScopePlugin(deckId), deckTranscodePlugin(deckId), viteSingleFile()]
      : []),
  ],
  base,
  define,
  publicDir,
  resolve: {
    // decks/ lives outside this package (repo root, one level up) and has
    // no node_modules of its own, so a bare "react"/"motion" import from
    // deck content would otherwise resolve by walking up the filesystem to
    // whatever node_modules it finds first (e.g. an unrelated checkout) —
    // a second copy of React breaks hooks across the module graph. Force
    // every resolution back to this package's own install.
    dedupe: ["react", "react-dom", "motion", "@testing-library/react"],
  },
  build: { outDir, assetsInlineLimit },
  server: {
    fs: {
      // decks/ lives beside webapp/ (repo root, one level up) since the
      // monorepo reorg — the dev server must be allowed to read and serve
      // it even though it sits outside this package's root.
      allow: [".", "../decks"],
    },
    // The app's own sidecar writes must not trigger a dev reload mid-session;
    // sidecar changes (deck layout, deck export settings) apply on the next
    // dev-server pass.
    watch: {
      ignored: [
        "**/deck.layout.json",
        "**/deck.export.json",
        "**/deck.drawing.json",
        "**/deck.drawing.svg",
      ],
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    css: true,
    setupFiles: "./vitest.setup.ts",
    passWithNoTests: true,
    // Vitest's default scan dir is `root` (this package, webapp/), so the
    // deck-colocated suites under decks/*/slides/ — one level up, outside
    // webapp/ entirely since the monorepo reorg — stopped being discovered.
    // Rebase the scan to the repo root and name exactly the two subtrees
    // that carry tests, so nothing else up there (docs/, dist/, sibling
    // harness worktrees) gets swept in.
    // dir rebases the include globs to the repo root — the two lists are a
    // coupled pair; dropping dir silently ends all test discovery.
    dir: "..",
    include: [
      "webapp/src/**/*.{test,spec}.?(c|m)[jt]s?(x)",
      "decks/**/*.{test,spec}.?(c|m)[jt]s?(x)",
    ],
    // Harness worktrees live beneath this checkout, so Vitest otherwise
    // discovers their duplicated suites as if they belonged to this run.
    exclude: [...configDefaults.exclude, "**/.claude/worktrees/**"],
  },
});
