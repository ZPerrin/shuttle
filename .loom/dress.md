---
kind: loom-config
status: living
updated: 2026-07-06
---
# dress - how we track docs here

Shuttle is a single web application module rooted at the repository root. Treat `src/` as implementation structure inside that module, not a separate loom module, unless the app later splits into independently validated packages.

Keep `CLAUDE.md` excluded as a compatibility redirect to `AGENTS.md`. `AGENTS.md` remains the managed agent-facing front door.
