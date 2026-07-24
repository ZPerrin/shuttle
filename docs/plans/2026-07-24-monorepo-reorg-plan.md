---
kind: plan
status: superseded
updated: 2026-07-24
---

# Monorepo reorg (O7) — webapp/ extraction

Operator-approved shape: the application moves into `webapp/`; root keeps orientation and content only. NO root package.json / workspaces shim — the app is self-contained in `webapp/`, and npm files (package.json, lockfile, node_modules) live only there. Root after the move: `README.md`, `SECURITY.md`, `LICENSE`, `AGENTS.md`, `CLAUDE.md`, `decks/`, `docs/`, `dist/`, `webapp/`, dot-dirs (`.github`, `.loom`, `.claude`, `.gitignore`).

## Moves (git mv, committed BEFORE any content edits so history follows)

Into `webapp/`: `src/`, `public/`, `index.html`, `vite.config.ts`, `tsconfig.json`, `tsconfig.node.json`, `vitest.setup.ts`, `biome.json`, `scripts/`, `package.json`, `package-lock.json`.

## Path seams to sweep after the move (census each with grep before editing)

1. `webapp/src/decks/registry.ts` glob paths (`../../decks/*` → `../../../decks/*`) and any deck dev plugin resolving the decks root from the project root.
2. `decks/*/index.ts` and `decks/*/slides/*` imports of `../../src/...` → `../../webapp/src/...`.
3. Export output stays in ROOT `dist/`: `webapp/src/decks/deckArtifactPaths.ts`, `webapp/scripts/export-deck.mjs`, `webapp/src/build/exportConfig.ts` — paths become `../dist/...` relative to the webapp cwd (or resolve from the repo root explicitly). The tracked `dist/` artifacts themselves must NOT be modified or staged.
4. `webapp/vite.config.ts`: `server.fs.allow` for the out-of-root `../decks`, watcher-ignore sidecar patterns, anything assuming root === package dir.
5. `.gitignore`: node_modules/dist-adjacent patterns still correct for the new layout (webapp/node_modules).
6. `.github/workflows/ci.yml`: `working-directory: webapp` (or `defaults.run.working-directory`).
7. `.loom/scripts/warp-bootstrap`: its `npm install` now targets `webapp/`.
8. `.claude/launch.json` (if present at root): dev-server entries point commands at `webapp/`.
9. `AGENTS.md` + root `README.md` Getting Started: commands become `cd webapp && npm install / npm run dev / npm run gate`. README's export commands likewise.
10. Docs sweep: `docs/taxonomy.md` path columns and any `src/...` references in `docs/README.md`/roadmap/review status lines → `webapp/src/...` (do not touch retired/superseded plan docs' historical text).
11. `webapp/tsconfig*` project-reference/include paths that assumed root.

## Verification (all from `webapp/` unless noted)

- `npm install` (fresh worktree), then full `npm run gate` — must pass entirely.
- Dev-server boot: `npm run dev` in the background, curl `http://localhost:<port>/` for served HTML and confirm no startup errors mentioning decks resolution; kill it after.
- Export smoke: `node scripts/export-deck.mjs spectra` (smallest deck) — confirm it writes root `dist/decks/spectra/index.html` (non-trivial size), then `git restore dist` so tracked artifacts stay byte-identical. `git status` must show NOTHING under dist/ at the end.
- `git log --follow webapp/src/scenes/CanvasScene.tsx` shows pre-move history (proves the mv/edit separation worked).
