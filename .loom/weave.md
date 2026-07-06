---
kind: loom-config
status: living
updated: 2026-07-06
---
# weave - how we close work here

Close Shuttle feature branches by distilling durable docs, running the Loom doc linter, then handing back unless the operator explicitly asks for integration.

When integrating locally, merge feature branches into `master` with `--no-ff` and a written merge commit. Keep worktrees in place; delete merged branches when Git allows it, matching `[weave].cleanup = "always"`.

Use RSI to improve the opening workflow: file concrete experiments under `.loom/warp.md` `## Experiments`, not in `docs/roadmap.md`, unless they change product direction. Promote repeated closeout checks into `.loom/scripts/` only after the move is stable enough to be deterministic.
