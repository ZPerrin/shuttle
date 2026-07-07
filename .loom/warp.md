---
kind: loom-config
status: living
updated: 2026-07-07
---
# warp - how we open work here

start on a fresh feature branch like `feature/<slug>` - slug dirived from the skill call.

`worktree = harness` opens each worktree on a harness-named `claude/<worktree-name>` branch, which does not match this convention. When warp finds the current branch is a harness default (`claude/*`) rather than `feature/<slug>`, rename it before the first commit — `git branch -m feature/<slug>` — so the convention holds. If work has already started on the non-conforming branch (as in the deck-packaging session), flag the divergence at open and offer to rename.

Creative or feature work starts with the brainstorming skill before implementation. Keep the first self-demo concrete: build a real browser presentation experience, then extract framework surfaces only after repeated use proves the shape.

When executing an approved spec and plan, prefer subagent-driven development. The orchestrator stays in the high-level frame: divide the plan at the smallest useful integration seam, dispatch subagents with enough neighboring context to avoid churn, and review where outputs meet.

Start by experimenting with one to three plan tasks per subagent. Use single-task agents for risky or isolated changes; group adjacent tasks when the same files, concepts, or tests need to stay in one head. Reserve adversarial review for larger integration seams rather than forcing a full review loop around every tiny step.

Once the app exists, treat the live browser preview as the shared design surface. Run it, inspect what rendered, and revise against the artifact itself.

## Experiments

- For ad-hoc MVP turns, start from the live browser state and ship the smallest visible slice before expanding into durable docs or broader plans.
- On Windows, run Loom Bash helpers through WSL-style `/mnt/c/...` paths; if the sandbox blocks Bash, escalate the exact helper command instead of debugging the scripts first.
- When a feature-distillation branch is entirely uncommitted, say "handoff only" early in weave and stage durable docs separately from the code delta.
- For URL-addressable visual state, add one regression that reconstructs the exact browser URL before relying on a live browser smoke test.
- Gate implementer and verify passes on `tsc -b && vitest run` together, not vitest alone: this repo's TS project references let a change pass vitest while `tsc -b` fails (e.g. TS6307 when `vite.config.ts`, governed by `tsconfig.node.json`, imports from `src/`). If a build-tooling file starts importing `src/`, add it to that project's `include` in the same step.
- The Chrome-based browser preview cannot reproduce Safari-specific limits (e.g. `history.replaceState` ~100/10s throwing during a drag). For fixes touching rapid history/storage APIs, name the browsers and encode the frequency contract in a jsdom regression rather than trusting a single-browser manual repro.
- When dispatching a subagent to delete a shared module, tell it to grep for every importer and realign them, not a fixed file list — deleting `workbenchStory` had a third coupled test (`DomSceneRenderer`) the plan's file list missed.
- Pin the worktree's preview to a dedicated non-default port in `.claude/launch.json` (5188 worked); the Vite default 5173/5174 collided with the operator's own dev servers running from the main checkout.
- Enforce `branch_convention` at warp open: the harness worktree setting created a `claude/<name>` branch, not `feature/<slug>`. Next warp, check the current branch first and `git branch -m feature/<slug>` before any commit when it is a `claude/*` default; if commits already exist, surface the mismatch to the operator rather than silently proceeding.
