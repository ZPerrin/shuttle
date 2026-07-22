---
kind: loom-config
status: living
updated: 2026-07-21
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

- 2026-07-21: Verify the CLAUDE.md `@AGENTS.md` import at next warp: without reading any file, can the session quote the docs/specs–docs/plans naming law? The bare markdown link demonstrably loaded nothing (this session misplaced its spec/plan because of it); if the law still isn't in fresh context, the import form needs investigating. Subagents can't test this — their instruction block snapshots at session start.

- 2026-07-20: Decouple `App.test` from the live deck set — it keeps biting. The ③/④ work forced ~5 rounds of `App.test.tsx` surgery, and the O11 pass added more coupling: a second `deck=` assertion surfaced mid-task, and the new address-matrix tests hardcode spectra/clockwork ids, row strides, and a frame's target scale. Next deck-set OR nav change, first extract a synthetic fixture deck with stable ids/positions/counts for those interaction tests, so content and behaviour edits stop forcing test surgery.

- 2026-07-21: Drive gestures as element-dispatched `PointerEvent` sequences, not coordinate clicks. `el.dispatchEvent(new PointerEvent('pointerdown', {clientX…}))` + window-dispatched moves/up exercised the full drag pipeline (capture, projection under canvas zoom, drop resolution, state commit) deterministically at any scale — while `computer` coordinate drags kept missing (screenshot-pixel vs CSS px is a 1.25× mismatch; synthetic hover never sets `:hover`, so hover-revealed controls are untargetable by pointer). Anchor coordinates on `getBoundingClientRect`, dispatch on the element, assert via DOM probe. (Adversarial-review-before-merge experiment graduated: confirmed a second time — the review caught the open-strip measurement defect green tests and a happy-path walk missed — and now lives as standing practice in the orchestration protocol.)
