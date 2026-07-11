---
kind: roadmap
status: living
updated: 2026-07-11
---
# Shuttle Roadmap

Shipped behavior lives in [README.md](../README.md) (surface, keys, export) and [specs](specs/) (design decisions); this file holds only what comes next.

## Now

- File System Access API write-back so the UI can persist deck structure into a UI-owned `decks/<id>/deck.layout.json` sidecar. Design approved in [specs/2026-07-11-deck-write-back-design.md](specs/2026-07-11-deck-write-back-design.md); this is the write-back slice the chain graph deferred.
  - Survey: the codebase has zero persistence — route edits live in `App` `useState` and only the view address survives reload via URL params. A deck is executable TS whose scenes embed live React elements, discovered by an eager Vite glob, so the sidecar (not TS patching) carries UI edits; demo even computes scene positions (`index * STRIDE`), leaving no literals to patch.
- Single-file `--inline` export alongside the static bundle. The exported artifact is the fullscreen stage flow, booting at the first route stop; write-back is its prerequisite (the build cannot see app state).
  - Survey: the flag is a stub — `scripts/export-deck.mjs` parses `--inline` and sets `SHUTTLE_INLINE=1`, but nothing reads it; `deckBuildOptions` ignores it and both paths emit the same multi-file bundle under `dist/decks/<deck>/`. Video inlining is an open question; images can ride data URIs.
- Zoom-aware rendering beyond collapsed-deck elision.
  - Survey: scale bands (`world`/`map`/`focus`/`detail`) exist and drive drag gating plus one CSS rule (route-graph fade at detail), but content LOD is layout-state driven only — buried stack cards skip React content entirely while every visible scene renders its full live component at all scales.

## Ideas

- Presenter controls that expose route, camera, progress, and live edit hooks without crowding the canvas. The numbered ribbon and presenter rail were tried and retired; the chain graph is the current answer to route visibility.
- Browser verification scripts once the manual loop repeats: desktop/narrow screenshots, basic control dispatch, and layout checks.
- Capture export paths — image, PDF, video — if the live artifact earns them.
- Search-driven cross-deck workflows that can clone or reference slides into new compositions without erasing their source-deck identity.
