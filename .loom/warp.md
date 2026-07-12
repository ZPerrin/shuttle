---
kind: loom-config
status: living
updated: 2026-07-12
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
- Before verifying any fix against "the running server," identify the server first: enumerate listening ports, resolve each PID's working directory, and confirm the junction/`--prefix` target matches the branch under edit. This session's phantom bugs came from fixes landing in deck-export while the junction served deck-write-back and the only live server was master.
- When a graphical bug resists fixes, stop tooling and ask the operator for the exact repro gesture; "Cmd+R with URL params vs clean root URL" localized in one turn what several verification rounds missed. Ask for the discriminating observation before instrumenting.
- Multiple `deck.layout.json` sidecars accumulated across checkouts and misled debugging. When a bug involves persistence, diff every copy of the persisted artifact across worktrees before theorizing about the code.
- Fresh harness worktrees branch from origin/master, which is stale when local master is unpushed, and arrive without node_modules. Open with `git merge --ff-only master` then `npm ci` before the first gate run.
- Worktree removal on Windows: kill node processes whose CommandLine matches the worktree path first, then remove; if the final directory handle is held by the session itself, `git worktree prune` the registry and leave the empty husk — it clears when the session ends.
