---
kind: loom-config
status: living
updated: 2026-07-03
---
# weft - how we close work here

Feature branches merge locally into `master` with `--no-ff` after the closeout gate passes.

Before merging, review the session for workflow improvements in `warp` and `weft`: what was repeated, what was ambiguous, what should become a script, and what should stay prose. Record only durable candidates in `docs/roadmap.md` or the relevant `.loom` skill nudge.

Keep the worktree after merge, but delete the merged branch when Git allows it.
