---
kind: plan
status: living
updated: 2026-07-23
---

# Pre-OSS Draw-down — "now" batch plan

Executes batch 1 of [the pre-OSS review](../reviews/2026-07-23-pre-oss-codebase-review.md)'s suggested sequencing: A1–A4, B1, B5 typos, C9, C10, D5 deletions. Orchestrated as eight file-disjoint subagent units dispatched in parallel in this worktree (`feature/pre-oss-drawdown`). The orchestrator owns the full gate, staging, and commits; each unit owns only its scoped files and scoped checks.

Shared rules for every unit:

- Work only in the files your unit names. If the fix genuinely needs another file, report BLOCKED with your diagnosis instead of touching it.
- Do NOT use the browser pane. Verify with targeted `npx vitest run <paths>` and `npx tsc -b` only.
- Before deleting any export, census it: `grep -rn` the symbol across `src/`, `scripts/`, `decks/`, tests (repo root, excluding node_modules) and record the consumer count in your report.
- If a required test or claim is unsatisfiable against the actual code, report BLOCKED — don't force it.
- Final report: files changed, checks run with results, judgment calls made, anything the review got wrong.

## Unit 1 — A1: DiagramSlide layout-space math

File: `src/slides/DiagramSlide.tsx`. `onWheel` (~L144) and `onPanMove` (~L173) mix `getBoundingClientRect()`/raw client deltas with layout-space `fit`/`view` values. Convert screen deltas to layout space by the live scale factor (`bounds.width / clientWidth` style), exactly as `enterAnchor` in the same file already does. Do NOT create a shared module (D3 is a later batch). Behavior at scale 1 must be pixel-identical; cursor-anchored zoom and pan speed must become correct under canvas zoom.

## Unit 2 — A2: DrilldownModal key ownership

Files: `src/slides/DrilldownModal.tsx` (key capture at L45–66) plus the test file holding the existing ArrowRight modal test. Extend the captured set: Space and PageDown → next; Shift+Space and PageUp → prev; Home/End swallowed. Keep the existing text-entry yield. Add one test beside the ArrowRight one proving Space no longer reaches the presentation keymap while the modal is open.

## Unit 3 — A3 + D5(css): token fixes + dead CSS

Files: `src/styles/global.css`, the tokens module (`tokens.ts` / dark tokens) and its contract test if it needs a fixture update.
- `global.css:673` `.search-palette-empty` uses nonexistent `--shuttle-space-5` (scale is 1,2,3,4,6,8,12) so padding drops to 0 — pick the nearest real token to the evident intent and say which you chose.
- `--shuttle-color-danger` (used ~`global.css:920`) is defined nowhere and lives on its fallback. Promote it into the token definitions with light + dark variants (light = current fallback value; choose a dark variant consistent with the existing dark palette) so the globalCss contract test enforces it.
- Delete dead CSS blocks `.app-primary` and `.app-command-button` (~40 lines, retired top-bar leftovers) after a census shows no code/test references.

## Unit 4 — A4: `__shuttleDrawing.save` stale closure

Files: `src/drawing/DrawingSurface.tsx` (L415–428), `AGENTS.md`. The dev probe re-registers on every `save` identity change and held references close over stale bindings. Apply the ref pattern the file already uses elsewhere: `saveRef.current = save`, register the probe once with `() => saveRef.current()`. Then shrink the AGENTS.md `window.__shuttleDrawing` paragraph's stale-closure workaround prose to a single sentence (keep the API listing and the `color: inherit` note — those remain true).

## Unit 5 — B1 + B5: license, package metadata, README typos

Files: `LICENSE` (new), `package.json`, `README.md`.
- Add an MIT LICENSE, copyright 2026 Zebulon Perrin. (Flagged for operator confirmation at review — MIT is the default assumption, not a ruling.)
- `package.json`: add `license: "MIT"`, a one-line `description` (grep README's tagline), `repository` (from `git remote -v`; if no remote, omit and note it), `author`, `engines` (match the Node major the repo actually uses — check `.nvmrc`/CI/docs, else `">=20"`). Keep `private: true`. Set `version` to `0.1.0`.
- README typos only: "authored an organized" → "authored and organized"; "a a single html file" → "a single html file". Community files and frontmatter rendering are out of scope.

## Unit 6 — C9: collapse SlideRenderer

Files: `src/renderers/` (`SlideRenderer` pass-through and its consumer). SlideRenderer is a 47-line prop-for-prop pass-through with one consumer and one implementation (`DomSlideRenderer`). Census consumers, point them at `DomSlideRenderer` directly, delete the pass-through. Keep test coverage green; rename references consistently.

## Unit 7 — C10: one keybinding table (+ dead `getCommandById`)

Files: `keymap.ts`, `commands.ts` (locate under `src/`), and any consumer reading display shortcut strings. Today keymap hard-codes key→command and commands.ts repeats the bindings as display strings with nothing checking agreement. Build a single table of `{id, label, group, keys, displayShortcut}` and derive both the runtime keymap and the display strings from it. Preserve every existing binding exactly (census both files first and diff the derived output against the old values — ideally as a test). Also: `getCommandById` is reported dead — census, and delete if confirmed.

## Unit 8 — D5: dead code and export-surface pruning

Files: wherever the census leads, EXCEPT `global.css` (Unit 3), `commands.ts`/`keymap.ts` (Unit 7), and Units 1–6's files. Per AGENTS.md discipline, census every symbol before touching it. Reported items:
- Truly dead: `FLIGHT_EASING_CSS`.
- Dead in production: `zoomToScale`, `flyToScale`, `FLIGHT_DURATION_MS`, `appendFrameToRoute`, `moveFrameInRoute` (taxonomy-retired route commands), `resolveActiveDeckId`, `arrangeSlidesAsDeckRows`, `spawnRunner`.
- `rectBoundaryPoint` is test-only because `chainEdges` re-implements it inline — recompose `chainEdges` to call it (keep the symbol, delete the inline copy).
- AppChrome's bank-rail render branch is unreachable from the all-strip default — drop it and normalize stored `"bank"` rail state to strip on read.
- Dead import `parseCanvasAddress` in `CanvasScene.tsx`; write-only field `CanvasSceneAddress.deckId`.
- Un-export symbols whose census shows only same-module/test consumption (list each in your report).
If a "dead" symbol turns out live, keep it and say so — the review is a claim, not a verdict.

## Integration

Orchestrator after all units land: full `npm run gate`, spot-verification of the riskiest diffs (A1 math, C10 derivation, D5 deletions), one adversarial review pass over the combined diff, then staged commits.
