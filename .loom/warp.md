---
kind: loom-config
status: living
updated: 2026-07-18
---
# Warp - how we open work here

## Choosing the turn

- The roadmap's `## Next Turn` is the suggested opening move; `## Options` is the indexed menu (O-numbers against M-milestones). Absent operator direction, open the suggested turn; either party may swap in another option — by argument, mood, or coin flip. Say which option the session is taking.

- Pick one experiment from the rolling set below and actually try it this session; report how it went at weave.

## Workspace

- Branch/worktree behavior is configured in `loom.toml` (`feature/<slug>`, harness worktrees, fork from `master`). The `[warp]` hook runs `.loom/scripts/warp-bootstrap` in the fresh worktree — renames a harness `claude/*`/`codex/*` branch, fast-forwards onto local master, installs `node_modules`, prints the readout. The hook is new: report friction at weave. Run all commands from the worktree root.

- The Browser pane resolves `.claude/launch.json` from the main checkout, never the worktree: add a bridge entry there (`name: dev-<slug>`, `cwd` pointing at the worktree, unique port). Weave prunes entries whose `cwd` is gone.

## Experiments

_Process and harness nudges — the RSI loop's bench._

- 2026-07-16: Redundancy verdicts by readout diff — when a UI surface is suspected redundant, drive the rival path (URL address, sibling palette) and byte-compare the canvas state readouts before deciding; the jump palette retired on that evidence in minutes. The chrome/command-palette rework is full of candidates.

- 2026-07-16: Dead-export census before moving code — `grep -rl` each export minus its home file, sorted by consumer count; surfaces both dead code and the true module seams, cheap enough to run before any extraction.

- 2026-07-16: Exercise the harness task-chip flow — file a `spawn_task` chip on the next suitably scoped follow-up and run it through end to end; chips don't survive app restarts, so this line is the durable copy.
