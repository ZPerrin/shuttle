---
kind: loom-config
status: living
updated: 2026-07-23
---
# Warp - how we open work here

## Choosing the turn

- The roadmap's `## Next Turn` is the suggested opening move; `## Options` is the indexed menu (O-numbers against M-milestones). Absent operator direction, open the suggested turn; either party may swap in another option — by argument, mood, or coin flip. Say which option the session is taking.

- Pick one experiment from the rolling set below and actually try it this session; report how it went at weave.

## Workspace

- Branch/worktree behavior is configured in `loom.toml` (`feature/<slug>`, harness worktrees, fork from `master`). The `[warp]` hook runs `.loom/scripts/warp-bootstrap` in the fresh worktree — renames a harness `claude/*`/`codex/*` branch, fast-forwards onto local master, installs `node_modules`, prints the readout. The hook is new: report friction at weave. Run all commands from the worktree root.

- The Browser pane resolves `.claude/launch.json` from the worktree itself (verified 2026-07-18 by sentinel-file test; the old main-checkout bridge advice is retired). For UI work, add **two** dev-server entries to the worktree's launch.json and start both: `dev-<slug>-agent` and `dev-<slug>-operator`, on adjacent ports (convention: agent on an odd port like 5193, operator one above). The agent drives only its own tab by explicit tabId; the operator works in the operator tab. Both serve the same worktree code; persisted state is shared, live state is not. These entries are worktree-local scaffolding: revert them before the weave commit so master's launch.json never accumulates dead slug entries. Weave prunes entries whose worktree is gone.

## Experiments

_Process and harness nudges — the RSI loop's bench._

- 2026-07-23: When the operator reports the same visual defect a second time, DELETE the styling element rather than re-tuning it. The Excalidraw session's "blue overlay" took three reports to die because each pass removed one blue property while defending another (fill → shadow → stroke) as "the intentional accent." The operator's repeated word ("blue") was the spec; the agent's taste was the bug. Second report = the element goes, ask questions after.
- 2026-07-23 (drawdown session): In parallel waves, subagent briefs must forbid FULL-suite runs — scoped tests only, the orchestrator owns the gate. Two units this session burned time investigating "failures" that were just sibling units' mid-edit files (512/515, a transient TS2440); a third correctly attributed via `git stash`-and-recheck, which cost more than never looking. The one shared file per wave (tsconfig.node.json twice) merged fine — name shared config files in the brief as append-only when two units must touch one.
- 2026-07-23 (drawdown session): One opus adversarial review per wave over the combined diff paid every time it could: dark-theme regressions no test sees, a silently weakened error contract, GitHub-frontmatter blobs — and wave 6's clean pass was itself the evidence to merge confidently. Pair it with SendMessage-resume to the original unit agent for fixes (context intact, fix landed in minutes). Keep both as the standing wave-close protocol. (Scored out: the spot-verify-before-publishing bullet — confirmed again across six waves, graduated to agent memory's orchestration protocol.)
- 2026-07-23: During live operator co-authoring, snapshot-commit the machine-written sidecars at each fix milestone. The drawn-overview extraction binding was silently eaten by a pre-fix save race and only surfaced at weave (diff archaeology against HEAD found it). Cheap habit: after any bug fix touching the write path, commit the operator's current sidecar state so drift has a dated baseline. (Scored out: the 2026-07-20 deck-set bullet — tried this session via registry-derived helpers in App.test, worked, graduated; the 2026-07-22 hover-repro bullet — confirmed twice more, its prose already lives in AGENTS.md.)
