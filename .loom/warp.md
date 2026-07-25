---
kind: loom-config
status: living
updated: 2026-07-25
---
# Warp - how we open work here

## Choosing the turn

- The roadmap's `## Next Turn` is the suggested opening move; `## Options` is the short, release-named turn menu. Options use the current release prefix (`0.1.0-H#`, `0.1.0-R#`, `0.1.0-D#`, `0.2.0-P#`) rather than the retired O/M milestone scheme, and the numbered release sections remain the source of scope truth. Absent operator direction, open `## Next Turn`; either party may swap in another option. Say which option the session is taking.

- Pick one experiment from the rolling set below and actually try it this session; report how it went at weave.

## Workspace

- Branch/worktree behavior is configured in `loom.toml` (`feature/<slug>`, harness worktrees, fork from `master`). The `[warp]` hook runs `.loom/scripts/warp-bootstrap` in the fresh worktree — renames a harness `claude/*`/`codex/*` branch, fast-forwards onto local master, installs `node_modules`, prints the readout. The hook is new: report friction at weave. Run all commands from the worktree root.

- The Browser pane resolves `.claude/launch.json` from the worktree itself (verified 2026-07-18 by sentinel-file test; the old main-checkout bridge advice is retired). For UI work, add **two** dev-server entries to the worktree's launch.json and start both: `dev-<slug>-agent` and `dev-<slug>-operator`, on adjacent ports (convention: agent on an odd port like 5193, operator one above). The agent drives only its own tab by explicit tabId; the operator works in the operator tab. Both serve the same worktree code; persisted state is shared, live state is not. These entries are worktree-local scaffolding: revert them before the weave commit so master's launch.json never accumulates dead slug entries. Weave prunes entries whose worktree is gone.

## Experiments

_Process and harness nudges — the RSI loop's bench._

- 2026-07-25: For visual deck polish, inspect the addressed presentation scene with browser geometry before tuning by CSS instinct. The Lab deck's deck-level card looked plausible in code but measured only 25-28px wide in the preview; DOM ratios plus a screenshot localized the fix quickly.
- 2026-07-24: Verify the worktree before feature work, not just the branch: `git symbolic-ref --short HEAD` (the warp hook once reported success on a detached HEAD) AND a green base gate — the deck-creation branch was cut from a red base (an orphaned deleted-deck test) and the first implementer burned a stash-archaeology loop proving the failure was pre-existing. Repair or merge master before dispatching. (Folds in the earlier branch-postcondition bullet.)
- 2026-07-25: In a rolling multi-worktree consolidation, checkpoint the integrated branch after each approved source import and green gate. Leaving the whole release delta dirty on a detached worktree until weave made provenance and closeout unnecessarily fragile.
