---
kind: roadmap
status: living
updated: 2026-07-11
---
# Shuttle Roadmap

Shipped behavior lives in [README.md](../README.md) (surface, keys, export) and [specs](specs/) (design decisions); this file holds only what comes next.

## Now

- File System Access API write-back so the UI can persist deck structure. Route edits (drag reorder, orphaning, splice-back, `[` / `]`) commit through one path but stay session-local; this is the write-back slice the chain graph deferred. See [specs/2026-07-08-chain-graph-orphaning-design.md](specs/2026-07-08-chain-graph-orphaning-design.md).
- Prune unused scene kinds: `src/scenes` registers `title`, `annotation`, `data`, and `media`, but every shipped deck scene is `custom`.
- Single-file `--inline` export alongside the static bundle.
- Zoom-aware rendering beyond collapsed-deck elision.

## Ideas

- Presenter controls that expose route, camera, progress, and live edit hooks without crowding the canvas. The numbered ribbon and presenter rail were tried and retired; the chain graph is the current answer to route visibility.
- Browser verification scripts once the manual loop repeats: desktop/narrow screenshots, basic control dispatch, and layout checks.
- Capture export paths — image, PDF, video — if the live artifact earns them.
- Search-driven cross-deck workflows that can clone or reference slides into new compositions without erasing their source-deck identity.
