---
kind: loom-config
status: living
updated: 2026-07-12
---
# weave - how we close work here

A weave into master means the operator is done with the work unit entirely.
Close-out owns retiring the worktree — the operator reviews in an IDE and
runs a dev server pointed at the worktree, and neither should block removal.

- Stop any dev server whose process cwd or `--prefix` junction resolves to
  the worktree: enumerate listening ports, resolve each PID, kill the tree.
- Delete any port-junction (`C:\Users\Zebulon\shuttle-wt-*`) pointing at the
  worktree.
- If the worktree is dirty, show the operator exactly what is uncommitted
  (`git status` + a short diff summary) and ask once to confirm discard.
  On confirmation — or on a clean tree — remove without further ceremony.
- Remove with `git worktree remove --force` so IDE-held file locks and
  untracked build output don't block; retry once after killing node
  processes whose CommandLine matches the worktree path. If the final
  directory handle is held by the session itself, `git worktree prune`
  the registry and leave the empty husk — it clears when the session
  ends. This deliberately overrides the skill's never-remove default.
- Then delete the merged branch (`cleanup = always`).

## Vocabulary harvest

During distill, sweep the session for names: terms the operator used for
parts of the system, and names the slice itself minted (a new component,
gesture, or seam that got called something). Route each into the tables in
[docs/taxonomy.md](../docs/taxonomy.md) — term, code anchor, one owning
clause. If the operator's word and the code's word disagree, record the
operator's term and flag the rename for the taxonomy sweep rather than
inventing a third. The vocabulary accretes at every weave; the taxonomy
doc is its only home.

## Plan and spec retirement

Plans and specs are working docs for in-flight slices, not records. When a
weave into master lands the feature a plan or spec describes, distill
anything still durable and useful into the living project docs (taxonomy,
roadmap, charter, READMEs), then delete the plan and spec outright — the
code and its tests are the record. Git history keeps the full text if it
is ever needed. A spec survives a weave only while some part of what it
describes has not landed.

## Experiment reconciliation

As part of the RSI retro, run a weft pass scoped to `## Experiments` in
`.loom/warp.md`: score each bullet against what actually happened this
session, then cut and route by the editorial ethos. Confirmed nudges
(tried, helped) graduate out of the list into the durable prose of the doc
that owns them and the bullet is deleted; refuted or stale bullets are
pruned, not hoarded; untried-but-live bullets stay. New experiments from
this session's snags append as usual — the list holds only live, testable
nudges, and the moment one is settled it either becomes convention or
disappears.
