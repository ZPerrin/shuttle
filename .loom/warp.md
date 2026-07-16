---
kind: loom-config
status: living
updated: 2026-07-15
---
# warp - how we open work here

Open each unit on a fresh `feature/<slug>-short-description` branch in a harness worktree. If the harness creates a `claude/*` or `codex/*` branch, rename it before the first commit. Fresh worktrees branch from origin/master (stale when local master is unpushed) and arrive without node_modules: run `git merge --ff-only master` then `npm ci` before the first gate. Run commands from the active worktree root.

For an approved spec and plan, keep the orchestrator at the integration seam. Commit the plan inside the active worktree before delegation. Parallelize only file-disjoint tasks and keep shared surfaces serial; subagents own scoped files and scoped checks, while the orchestrator owns the full gate, staging, and commits. This extends to creative work: five decks were authored in parallel with zero content rework because the orchestrator wrote detailed per-unit briefs first (aesthetic, per-scene spec, engineering constraints, jsdom limits) and committed them before dispatch — the brief-writing cost is the price of the wall-clock win, and integration misses stay orchestrator-side.

Use one agent for risky or isolated changes; group adjacent tasks only when shared context makes the handoff costlier than the work. Reserve one adversarial review for ambiguous integration seams rather than reviewing every small task.

At session open, read `## Experiments` below and pick one or more that plausibly apply to the coming work. Enact them during the session — actually run the nudge, don't just acknowledge it — and note in passing which were tried so weave can score them at close-out.

## Experiments

- Shell-side line edits (sed) on a file invalidate the harness Edit tool's read state. Batch line-range deletions before text edits, or re-read between the two. *(Scored 2026-07-15: earned its keep across a repo-wide rename; sharpened below.)*
- BSD sed on this machine: `\b` silently no-ops — use `[^A-Za-z0-9_]` classes; quote-anchored patterns (`s/"foo-/`) miss later members of compound classNames; character-class patterns rewrite CSS selector strings (`.route-graph` → `.slideRoute-graph`). Census the exact token set first (`grep -rioE` + `sort -u`), sweep, then run the full gate between batches — every corruption this session was caught inside one gate cycle.
- Vocabulary migrations: sequence so two meanings of a word never coexist — vacate the word repo-wide first (scene→slide), then reintroduce it with the new meaning (stage→scene). The ambiguous middle is where drift breeds.
- When fanning out parallel deck (or module) authors, pre-scaffold every unit's registration surface first — a valid `deck.meta.json` plus a minimal `index.ts` — so the registry's eager glob never sees a half-written folder; this session a mid-flight deck transiently broke every registry-dependent suite.
- Worktree preview bridge: the Browser pane resolves `.claude/launch.json` from the session launch directory (main checkout), never the worktree — the worktree's own copy is a decoy. At warp, add an entry to the MAIN checkout's launch.json (`name: dev-<slug>`, `cwd: .claude/worktrees/<slug>` — `cwd` is a documented field — unique port); at weave, prune entries whose `cwd` no longer exists. The canvas-scene slice needs this on day one.
