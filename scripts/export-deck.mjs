#!/usr/bin/env node
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const inline = args.includes("--inline");
const deck = args.find((arg) => !arg.startsWith("--")) ?? "demo";

const env = { ...process.env, SHUTTLE_DECK: deck };
if (inline) {
  env.SHUTTLE_INLINE = "1";
}

console.log(`Exporting deck "${deck}"${inline ? " (single-file)" : ""}...`);

const result = spawnSync("vite", ["build"], { stdio: "inherit", env, shell: true });

if (result.status === 0) {
  console.log(`Done. Bundle written to dist/decks/${deck}/`);
}

process.exit(result.status ?? 1);
