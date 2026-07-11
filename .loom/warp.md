---
kind: loom-config
status: living
updated: 2026-07-11
---
# warp - how we open work here

Open each unit on a fresh `feature/<slug>-short-description` branch in a harness worktree. If the harness creates a `claude/*` or `codex/*` branch, rename it before the first commit. Run commands from the active worktree root.

For an approved spec and plan, keep the orchestrator at the integration seam. Commit the plan inside the active worktree before delegation. Parallelize only file-disjoint tasks and keep shared surfaces serial; subagents own scoped files and scoped checks, while the orchestrator owns the full gate, staging, and commits.

Use one agent for risky or isolated changes; group adjacent tasks only when shared context makes the handoff costlier than the work. Reserve one adversarial review for ambiguous integration seams rather than reviewing every small task.

## Experiments

- Prototype one atomic browser-evidence helper that opens an addressed state, performs a camera or drag action, and captures the screenshot, state readout, transform delta, and console result. Promote it only if repeated runs avoid stale-DOM and HMR false positives.
- Worktree sessions cannot reuse the shared launch.json port when another session's dev server holds it, and the harness ignores worktree-local launch.json. Try a second launch configuration (e.g. `shuttle-dev-alt` on 5190) in the root launch.json so parallel sessions have a sanctioned server each.
- Browser screenshots timed out repeatedly while the generative Field scene animated, but `read_page` and targeted `javascript_tool` assertions stayed reliable. Prefer DOM/console evidence for verification on this app; reserve screenshots for states without a live canvas in view.
- Shell-side line edits (sed) on a file invalidate the harness Edit tool's read state. Batch line-range deletions before text edits, or re-read between the two.
