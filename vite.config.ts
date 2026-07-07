import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { deckBuildOptions } from "./src/build/exportConfig";

const { base, define, outDir } = deckBuildOptions(process.env.SHUTTLE_DECK);

export default defineConfig({
  plugins: [react()],
  base,
  define,
  build: { outDir },
  test: {
    environment: "jsdom",
    globals: true,
    css: true,
    setupFiles: "./vitest.setup.ts",
    passWithNoTests: true,
  },
});
