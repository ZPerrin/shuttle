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

- The Browser pane resolves `.claude/launch.json` from the worktree itself (verified 2026-07-18 by sentinel-file test; the old main-checkout bridge advice is retired). For UI work, add **two** dev-server entries to the worktree's launch.json and start both: `dev-<slug>-agent` and `dev-<slug>-operator`, on adjacent ports (convention: agent on an odd port like 5193, operator one above). The agent drives only its own tab by explicit tabId; the operator works in the operator tab. Both serve the same worktree code; persisted state is shared, live state is not. Weave prunes entries whose worktree is gone.

## Experiments

_Process and harness nudges — the RSI loop's bench._

- 2026-07-16 (revised 2026-07-18): Task chips as loom side-quests. First run-through: the chip opened its own session and did the work, but then idled un-woven — the spawned prompt carried no warp/weave instructions, so nothing landed. Next trial: the chip prompt must itself instruct the session to warp into its own worktree, do the task, and weave autonomously back into the *spawning session's branch* (never master, never waiting for operator input); the parent session then folds it in at its own weave. Reserve chips for tasks small enough to delegate with confidence.

- 2026-07-18: Qualify the warp hook path. `warp-bootstrap $@` exited 127 at this session's warp (`.loom/scripts` isn't on PATH); the session ran the script by hand. Next warp, change `[warp].hook` to `bash .loom/scripts/warp-bootstrap $@` in `loom.toml` (a configure-boundary edit — confirm with the operator) and verify exit 0.

- 2026-07-18: Bind after-the-fact tests to the build, not the slice end. The no-TDD experiment's speed was real, but its validation batch — parked behind an open-ended polish phase — got skipped when the operator closed the slice early; the debt is now roadmap O5. Next no-TDD slice, land each task's tests inside that task's gate, or run the batch before polish rounds open.
