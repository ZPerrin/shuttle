#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { isValidDeckId } from "../src/build/devEndpointKit.ts";
import { deckArtifactPath, FALLBACK_DECK_ID } from "../src/decks/deckArtifactPaths.ts";

const args = process.argv.slice(2);
const shouldExportAll = args.includes("--all");
const requestedDeck = args.find((arg) => !arg.startsWith("--"));
const decksRoot = new URL("../../decks/", import.meta.url);

function deckMetaUrl(deck) {
  return new URL(`${deck}/deck.meta.json`, decksRoot);
}

function knownDecks() {
  return readdirSync(decksRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((deck) => existsSync(deckMetaUrl(deck)))
    .sort();
}

function exportDeck(deck) {
  if (!isValidDeckId(deck)) {
    console.error(`Invalid deck id "${deck}".`);
    process.exit(1);
  }

  if (!existsSync(deckMetaUrl(deck))) {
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
    console.log(`Done. Artifact written to ${deckArtifactPath(deck)}`);
  }

  return result.status ?? 1;
}

const decks = shouldExportAll ? knownDecks() : [requestedDeck ?? FALLBACK_DECK_ID];

for (const deck of decks) {
  const status = exportDeck(deck);

  if (status !== 0) {
    process.exit(status);
  }
}

process.exit(0);
