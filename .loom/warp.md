---
kind: loom-config
status: living
updated: 2026-07-22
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

- 2026-07-20: Decouple `App.test` from the live deck set — it keeps biting. The ③/④ work forced ~5 rounds of `App.test.tsx` surgery. Untried through the O10/O11 passes (chrome/address work, not deck-set), so still live: next deck-set OR nav change, first extract a synthetic fixture deck with stable ids/positions/counts for those interaction tests, so content and behaviour edits stop forcing test surgery. (This weave DID add `localStorage.clear()` to the App.test `beforeEach` — a smaller version of the same "stop tests leaking shared state" instinct.)

- 2026-07-22: Ask for the exact repro on the FIRST reply for any hover- or animation-timed visual bug. The O10 polish spent ~4 turns chasing a "hover gap" by hovering-then-measuring — which always reads flush, because the pane clears `:hover` between tool calls (now in AGENTS.md). It localized instantly the moment the operator named the element and the moment ("the non-hovered strip tabs, when a neighbour is hovered"). Reflex to build: when the symptom word is motion-y ("desync", "lag", "lip", "jitter", "gap") and the trigger is hover/transition, the discriminating question (which element, at what frame) beats any amount of live instrumentation — the pane structurally cannot hold the triggering state.
