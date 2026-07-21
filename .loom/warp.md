---
kind: loom-config
status: living
updated: 2026-07-20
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

- 2026-07-20: For stateful or interactive slides, verify in BOTH the canvas scene AND the presentation scene — they mount and behave differently, and the gap hides bugs. This session's bench work looked correct in the canvas scene; the operator-prompted presentation pass then surfaced two real defects the gate never saw: Escape was swallowed over an open settings bank (guard claimed the key, handler did nothing), and the presentation scene mounts each stateful slide TWICE (the canvas scene stays mounted under the presentation layer, so state doesn't carry across the flip — now roadmap O9). Adjacent browser-driving tactic that saved the session: screenshot pixel coords don't map 1:1 to page coords under devicePixelRatio/zoom, so coordinate clicks in the canvas scene land off-target — prefer `read_page` → `ref` clicks or JS-dispatched events, and read state back with a guarded JS probe rather than eyeballing a scaled screenshot.

- 2026-07-20: Decouple `App.test` from the live deck set — it bit again. The ③/④ work forced ~5 rounds of `App.test.tsx` surgery: the global-search count (`14`→`16` slides), the `wraps`→`clamps` nav assertion, a dead `freight-plates` region reference, and two export-over-presentation tests. The `canvas-native controls` block hardcodes real decks (spectra/clockwork) plus exact positions and counts as its expand/nav/search fixture. Next deck-set OR nav change, first extract a synthetic fixture deck with stable ids/positions/counts for those interaction tests, so content and behaviour edits stop forcing test surgery.

- 2026-07-20: Adversarial-review before merging risky multi-file chrome. The ③ rails restructure passed the gate green (379/379), yet an ultracode 3-dimension review workflow then surfaced 7 real defects the tests never covered — chrome-hidden search no-op, an out-of-scope CSS var (`--shelf-tab-h`), a deck-switch debounce leak, stale-query / zoom-restore lifecycle bugs, dead responsive CSS. When a change rewires shared god-files or lifecycle across several files, run an adversarial review workflow (reviewers by dimension → verify pass) as a close-out step, not just the gate. (Browser-probe-contract experiment retired — serializable guarded JS probes worked all session; the read-after-dispatch-needs-a-second-call rule lives in the browser-pane-quirks memory.)
