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
  untracked build output don't block; retry once after killing lockers if
  Windows still refuses. This deliberately overrides the skill's
  never-remove default.
- Then delete the merged branch (`cleanup = always`).
