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

- 2026-07-16: Redundancy verdicts by readout diff — when a UI surface is suspected redundant, drive the rival path (URL address, sibling palette) and byte-compare the canvas state readouts before deciding; the jump palette retired on that evidence in minutes. The chrome/palette polish turn is full of candidates.

- 2026-07-16 (revised 2026-07-18): Task chips as loom side-quests. First run-through: the chip opened its own session and did the work, but then idled un-woven — the spawned prompt carried no warp/weave instructions, so nothing landed. Next trial: the chip prompt must itself instruct the session to warp into its own worktree, do the task, and weave autonomously back into the *spawning session's branch* (never master, never waiting for operator input); the parent session then folds it in at its own weave. Reserve chips for tasks small enough to delegate with confidence.

- 2026-07-18: Browser-pane ownership during evidence loops — operator and agent drove the same pane concurrently this session (doubled keystrokes, phantom input in a type-to-select). Next loop, announce evidence-loop start/end in chat and treat the pane as agent-owned between, or read the surface back before writing to it.
