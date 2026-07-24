import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";
import { viteSingleFile } from "vite-plugin-singlefile";
import { deckDrawingDevPlugin } from "./src/build/deckDrawingDevPlugin";
import { deckExportDevPlugin } from "./src/build/deckExportDevPlugin";
import { deckLayoutDevPlugin } from "./src/build/deckLayoutDevPlugin";
import { deckScopePlugin } from "./src/build/deckScopePlugin";
import { deckTranscodePlugin } from "./src/build/deckTranscodePlugin";
import { deckBuildOptions } from "./src/build/exportConfig";

const { base, define, outDir, isDeckBuild, deckId, assetsInlineLimit, publicDir } =
  deckBuildOptions(process.env.SHUTTLE_DECK);

export default defineConfig({
  plugins: [
    react(),
    deckLayoutDevPlugin(),
    deckDrawingDevPlugin(),
    deckExportDevPlugin(),
    ...(isDeckBuild && deckId
      ? [deckScopePlugin(deckId), deckTranscodePlugin(deckId), viteSingleFile()]
      : []),
  ],
  base,
  define,
  publicDir,
  build: { outDir, assetsInlineLimit },
  server: {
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
    // Harness worktrees live beneath this checkout, so Vitest otherwise
    // discovers their duplicated suites as if they belonged to this run.
    exclude: [...configDefaults.exclude, "**/.claude/worktrees/**"],
  },
});
