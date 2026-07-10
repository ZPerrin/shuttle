---
kind: loom-config
status: living
updated: 2026-07-10
---
# warp - how we open work here

Open each unit on a fresh `feature/<slug>` branch in a harness worktree. If the harness creates a `claude/*` branch, rename it before the first commit. Run commands from the active worktree root. Before starting the preview, confirm the strict port in `.claude/launch.json` is free; sibling sessions may already own it.

For an approved spec and plan, keep the orchestrator at the integration seam. Commit the plan inside the active worktree before delegation. Parallelize only file-disjoint tasks and keep shared surfaces serial; subagents own scoped files and scoped checks, while the orchestrator owns the full gate, staging, and commits.

Use one agent for risky or isolated changes; group adjacent tasks only when shared context makes the handoff costlier than the work. Reserve one adversarial review for ambiguous integration seams rather than reviewing every small task.

## Experiments

- Add `**/.claude/worktrees/**` to Vitest's exclusions and compare main-checkout and active-worktree test counts. If they match, let config own the rule and remove this experiment.
- Prototype deterministic preview-port allocation for harness worktrees. Success is two simultaneous previews starting without manual edits to `.claude/launch.json`.
- Prototype one atomic browser-evidence helper that opens an addressed state, performs a camera or drag action, and captures the screenshot, state readout, transform delta, and console result. Promote it only if repeated runs avoid stale-DOM and HMR false positives.
