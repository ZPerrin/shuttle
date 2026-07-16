---
kind: loom-config
status: living
updated: 2026-07-15
---
# warp - how we open work here

Open each unit on a fresh `feature/<slug>-short-description` branch in a harness worktree. If the harness creates a `claude/*` or `codex/*` branch, rename it before the first commit. Fresh worktrees branch from origin/master (stale when local master is unpushed) and arrive without node_modules: run `git merge --ff-only master` then `npm ci` before the first gate. Run commands from the active worktree root.

For an approved spec and plan, keep the orchestrator at the integration seam. Commit the plan inside the active worktree before delegation. Parallelize only file-disjoint tasks and keep shared surfaces serial; subagents own scoped files and scoped checks, while the orchestrator owns the full gate, staging, and commits. This extends to creative work: five decks were authored in parallel with zero content rework because the orchestrator wrote detailed per-unit briefs first (aesthetic, per-scene spec, engineering constraints, jsdom limits) and committed them before dispatch — the brief-writing cost is the price of the wall-clock win, and integration misses stay orchestrator-side.

Use one agent for risky or isolated changes; group adjacent tasks only when shared context makes the handoff costlier than the work. Reserve one adversarial review for ambiguous integration seams rather than reviewing every small task.

Shell-side line edits (sed) on a file invalidate the harness Edit tool's read state — batch line-range deletions before text edits, or re-read between the two; this held across the taxonomy rename and the canvas-scene extraction (git mv does it too: re-read moved files at the new path before Edit/Write). BSD sed on this machine: `\b` silently no-ops (use `[^A-Za-z0-9_]` classes), quote-anchored patterns miss later members of compound classNames, character-class patterns rewrite CSS selector strings — census the exact token set first (`grep -rioE` + `sort -u`), sweep, then run the full gate between batches. Census from the repo root, never `src/` alone: root-level content dirs (`decks/`) import app modules, and test-facing strings (dialog names, button labels) carry vocabulary — both bit the cohesion slice. Worktree preview bridge: the Browser pane resolves `.claude/launch.json` from the main checkout, never the worktree — at warp, add a bridge entry there (`name: dev-<slug>`, `cwd: .claude/worktrees/<slug>`, unique port); at weave, prune entries whose `cwd` is gone. Confirmed end-to-end on the canvas-scene and cohesion slices.

Vocabulary migrations: sequence so two meanings of a word never coexist — vacate the word repo-wide first, then reintroduce it with the new meaning; the summon→palette fold confirmed the pattern (bare "palette" was disambiguated to command/search in the same pass that broadened it). State-cluster conversions (setter barrage → one atom) hold: census every setter call site first and convert compound sites before singles — three overlay states folded into one `activePalette` with zero rework, and the fold itself fixed a mutual-exclusion gap no test had caught. Browser-pane evidence scripts: wrap in async IIFEs (top-level `await` fails), and synthetic Enter never implicit-submits a form — click the submit control instead.

At session open, read `## Experiments` below and pick one or more that plausibly apply to the coming work. Enact them during the session — actually run the nudge, don't just acknowledge it — and note in passing which were tried so weave can score them at close-out.

## Experiments

- When fanning out parallel deck (or module) authors, pre-scaffold every unit's registration surface first — a valid `deck.meta.json` plus a minimal `index.ts` — so the registry's eager glob never sees a half-written folder; this session a mid-flight deck transiently broke every registry-dependent suite.
- Redundancy verdicts by readout diff: when a UI surface is suspected redundant, drive the rival path (URL address, sibling palette) and byte-compare the canvas state readouts before deciding — the jump palette retired on that evidence in minutes. Try it on the next winnow candidate; the chrome/command-palette rework queued in the roadmap is full of them.
- Dead-export census before moving code: `grep -rl` each export minus its home file, sorted by consumer count — surfaces both dead code (one function retired with the canvasUtils split) and the true module seams; cheap enough to run before any extraction.
