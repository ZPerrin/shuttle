---
kind: loom-config
status: living
updated: 2026-07-19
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

- 2026-07-18: Qualify the warp hook path. `warp-bootstrap $@` exited 127 again this session (`.loom/scripts` isn't on PATH); ran `bash .loom/scripts/warp-bootstrap` by hand — exit 0, now proven twice. The fix is one line: change `[warp].hook` to `bash .loom/scripts/warp-bootstrap $@` in `loom.toml`. Next warp, confirm the configure-boundary edit with the operator and apply it so warps stop needing the hand-run.

- 2026-07-19: Decouple App.test from the live deck set. This session's deck winnowing (three deletions plus a Spectra rebuild) cascaded into `src/App.test.tsx` five separate times — it hardcodes a real deck (was instrument, now spectra) as its expand/nav/drag/search fixture, along with exact slide positions and search-result counts. Next deck-set change, first extract a synthetic fixture deck with stable ids and positions for those interaction tests, so content edits stop forcing test surgery.

- 2026-07-19: Qualify the Browser probe contract. The in-app Browser's read-only evaluator exposed a non-extensible `window`, no `document.getAnimations()`, and no DOM constructors, so the prescribed reusable window probe could not install. Next UI turn, try one serializable evaluator with guarded DOM APIs across every addressed state; if it holds, replace the incompatible probe guidance in `AGENTS.md`.
