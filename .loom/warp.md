---
kind: loom-config
status: living
updated: 2026-07-15
---
# warp - how we open work here

Open each unit on a fresh `feature/<slug>-short-description` branch in a harness worktree. If the harness creates a `claude/*` or `codex/*` branch, rename it before the first commit. Fresh worktrees branch from origin/master (stale when local master is unpushed) and arrive without node_modules: run `git merge --ff-only master` then `npm ci` before the first gate. Run commands from the active worktree root.

For an approved spec and plan, keep the orchestrator at the integration seam. Commit the plan inside the active worktree before delegation. Parallelize only file-disjoint tasks and keep shared surfaces serial; subagents own scoped files and scoped checks, while the orchestrator owns the full gate, staging, and commits. This extends to creative work: five decks were authored in parallel with zero content rework because the orchestrator wrote detailed per-unit briefs first (aesthetic, per-scene spec, engineering constraints, jsdom limits) and committed them before dispatch — the brief-writing cost is the price of the wall-clock win, and integration misses stay orchestrator-side.

Use one agent for risky or isolated changes; group adjacent tasks only when shared context makes the handoff costlier than the work. Reserve one adversarial review for ambiguous integration seams rather than reviewing every small task.

Shell-side line edits (sed) on a file invalidate the harness Edit tool's read state — batch line-range deletions before text edits, or re-read between the two; this held across the taxonomy rename and the canvas-scene extraction. BSD sed on this machine: `\b` silently no-ops (use `[^A-Za-z0-9_]` classes), quote-anchored patterns miss later members of compound classNames, character-class patterns rewrite CSS selector strings — census the exact token set first (`grep -rioE` + `sort -u`), sweep, then run the full gate between batches. Worktree preview bridge: the Browser pane resolves `.claude/launch.json` from the main checkout, never the worktree — at warp, add a bridge entry there (`name: dev-<slug>`, `cwd: .claude/worktrees/<slug>`, unique port); at weave, prune entries whose `cwd` is gone. Confirmed end-to-end on the canvas-scene slice.

At session open, read `## Experiments` below and pick one or more that plausibly apply to the coming work. Enact them during the session — actually run the nudge, don't just acknowledge it — and note in passing which were tried so weave can score them at close-out.

## Experiments

- Vocabulary migrations: sequence so two meanings of a word never coexist — vacate the word repo-wide first (scene→slide), then reintroduce it with the new meaning (stage→scene). The ambiguous middle is where drift breeds.
- When fanning out parallel deck (or module) authors, pre-scaffold every unit's registration surface first — a valid `deck.meta.json` plus a minimal `index.ts` — so the registry's eager glob never sees a half-written folder; this session a mid-flight deck transiently broke every registry-dependent suite.
- Browser-evidence scripts through the pane's javascript tool: top-level `await` fails — wrap in an async IIFE (`(async () => {...})()`). Cost one retry on the canvas-scene slice.
- State-cluster conversions (setter barrage → patch API): census every setter call site first (`grep -n`), convert compound sites before singles, and resist introducing new refs mid-conversion — the one unplanned ref this session was reverted within a minute of landing.
