import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";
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
    // Harness worktrees live beneath this checkout, so Vitest otherwise
    // discovers their duplicated suites as if they belonged to this run.
    exclude: [...configDefaults.exclude, "**/.claude/worktrees/**"],
  },
});
