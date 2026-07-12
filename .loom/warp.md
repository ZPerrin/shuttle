---
kind: loom-config
status: living
updated: 2026-07-12
---
# warp - how we open work here

Open each unit on a fresh `feature/<slug>-short-description` branch in a harness worktree. If the harness creates a `claude/*` or `codex/*` branch, rename it before the first commit. Fresh worktrees branch from origin/master (stale when local master is unpushed) and arrive without node_modules: run `git merge --ff-only master` then `npm ci` before the first gate. Run commands from the active worktree root.

For an approved spec and plan, keep the orchestrator at the integration seam. Commit the plan inside the active worktree before delegation. Parallelize only file-disjoint tasks and keep shared surfaces serial; subagents own scoped files and scoped checks, while the orchestrator owns the full gate, staging, and commits.

Use one agent for risky or isolated changes; group adjacent tasks only when shared context makes the handoff costlier than the work. Reserve one adversarial review for ambiguous integration seams rather than reviewing every small task.

At session open, read `## Experiments` below and pick one or more that plausibly apply to the coming work. Enact them during the session — actually run the nudge, don't just acknowledge it — and note in passing which were tried so weave can score them at close-out.

## Experiments

- Prototype one atomic browser-evidence helper that opens an addressed state, performs a camera or drag action, and captures the screenshot, state readout, transform delta, and console result. Promote it only if repeated runs avoid stale-DOM and HMR false positives.
- Shell-side line edits (sed) on a file invalidate the harness Edit tool's read state. Batch line-range deletions before text edits, or re-read between the two.
