---
kind: loom-config
status: living
updated: 2026-07-25
---
# weave - how we close work here

A weave into master means the operator is done with the work unit entirely. Close-out owns retiring the worktree — the operator reviews in an IDE and runs a dev server pointed at the worktree, and neither should block removal.

- Before merging, confirm the target checkout (the main working tree on master) is clean; whitespace-only diffs on managed docs are clearable noise (confirm once, discard) rather than a merge blocker. Check it early, not at merge time.
- Stop any dev server whose process cwd resolves to the worktree: enumerate listening ports (`lsof -iTCP -sTCP:LISTEN`), resolve each PID's cwd (`lsof -p <pid> -a -d cwd`), kill the tree.
- If the worktree is dirty, show the operator exactly what is uncommitted (`git status` + a short diff summary) and ask once to confirm discard. On confirmation — or on a clean tree — remove without further ceremony.
- Remove with `git worktree remove --force` so IDE-held file locks and untracked build output don't block; retry once after killing node processes whose command line matches the worktree path (`pgrep -lf`). If the final directory handle is held by the session itself, `git worktree prune` the registry and leave the empty husk — it clears when the session ends. This deliberately overrides the skill's never-remove default.
- Revert the worktree-local launch.json scaffold (the `dev-<slug>-*` entries) before the weave commit; prune from the main checkout's `.claude/launch.json` any entry pointing at a worktree that no longer exists.
- Then delete the merged branch (`cleanup = always`).

## Vocabulary harvest

During distill, sweep the session for names: terms the operator used for parts of the system, and names the slice itself minted (a new component, gesture, or seam that got called something). Route each into the tables in [docs/taxonomy.md](../docs/taxonomy.md) — term, code anchor, one owning clause. If the operator's word and the code's word disagree, record the operator's term and flag the rename for the taxonomy sweep rather than inventing a third. The vocabulary accretes at every weave; the taxonomy doc is its only home.

## Roadmap turn

Keep [docs/roadmap.md](../docs/roadmap.md) cohesive at every close-out without
turning the numbered release sections into a session log:

- Rewrite `## Last Turn` as a 1-3 sentence outcome of this session (what landed,
  not how).
- Set `## Next Turn` to one suggested option from `## Options`; warp may still
  swap it.
- Reconcile `## Options` as the short active menu using release-named ids
  (`0.1.0-H#`, `0.1.0-R#`, `0.1.0-D#`, `0.2.0-P#`): retire what landed or died,
  promote only work that has become near-term, and keep it short enough for
  startup context.
- Keep the numbered release headings as durable scope and release truth. Touch
  Ready Scope, Final Release Decisions, Follow-Through Queue, or Unpinned Ideas
  only when product truth changed.

## Retro (RSI)

Score each `## Experiments` bullet in [.loom/warp.md](./warp.md) against what actually happened this session. Confirmed nudges (tried, helped) graduate into the durable prose of the doc that owns them; refuted or stale bullets are pruned, not hoarded; untried-but-live bullets stay. The list is a rolling window of at most three dated, high-value nudges — filing a new one means retiring the weakest — and every retro ends with the three best candidates standing.

## Weft handoff

Every pruning operation runs through `loom:weft` — invoke the skill and point it at the pieces that need cleanup rather than rewriting docs freehand. Weave distills, scores, and flags; weft makes the cuts. Its standing diet at close-out:

- `docs/specs/` and `docs/plans/`: working docs for in-flight slices, not records. Once the feature lands, distill anything still durable into the living docs, then weft deletes them outright — the code and its tests are the record, and git history keeps the full text. A spec survives a weave only while some part of what it describes has not landed.
- `## Experiments` in warp.md: weft executes the retro's verdicts — routes graduated prose into its owning doc, cuts scored-out bullets by the editorial ethos.
- Any doc the session left stale, duplicated, or misrouted — flag it during distill and let the weft pass make the cuts.
