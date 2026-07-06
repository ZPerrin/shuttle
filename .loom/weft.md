---
kind: loom-config
status: living
updated: 2026-07-06
---
# weft - how we edit docs here

Treat Shuttle as one root web application module. Do not promote `src/` into a separate documentation module unless the app later splits into independently validated packages.

Use weft for editorial passes only: prune stale plans, compress duplicated design language, and route durable facts to `README.md`, `docs/README.md`, `docs/canvas-language.md`, or `docs/roadmap.md`. Keep front doors short and project-facing.

Preserve `docs/design/` when it points to a current browser-inspectable artifact. Prune dated plans and specs only after their durable decisions have moved to the smallest stable home.

When a deterministic documentation step repeats, propose a `.loom/scripts/` helper through dress or weave instead of narrating the workaround in reader-facing docs.
