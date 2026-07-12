#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const deck = process.argv.slice(2).find((arg) => !arg.startsWith("--")) ?? "deep-time";

if (!existsSync(new URL(`../decks/${deck}/deck.meta.json`, import.meta.url))) {
  console.error(`No deck at decks/${deck}/ (missing deck.meta.json).`);
  process.exit(1);
}

console.log(`Exporting deck "${deck}"...`);

const result = spawnSync("vite", ["build"], {
  stdio: "inherit",
  env: { ...process.env, SHUTTLE_DECK: deck },
  shell: true,
});

if (result.status === 0) {
  console.log(`Done. Artifact written to dist/decks/${deck}/index.html`);
}

process.exit(result.status ?? 1);
