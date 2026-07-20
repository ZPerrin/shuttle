---
kind: roadmap
status: living
updated: 2026-07-20
---
# Roadmap

## Last Turn

A UI polish & animation pass landed across all six fronts: a Lab chrome test-bed slide and a refactored attention prototype (mirrored centre **Settings** tab, frosted titles); winnowed clockwork/freight copy, with Freight rebuilt as a progressive media showcase around a real ~20 s fractal-zoom reel and an ethereal score; the full navigation suite (hover redirects E/F, a column/row/grid/free **deck-arrange** control keyed 1–4, non-cyclic cross-deck arrow-nav, presentation-scene nav, first-deck-on-load framing, and expand-occlusion clearance); the rails restructured (search and export into rail drawers, zoom/theme a contained tab); and **honest** collapsed-deck stacking. An adversarial review workflow hardened the chrome changes; the gate stayed green throughout.

## Next Turn

Suggested: **the rail-shelf validation batch, now larger (O5, M3)** — the ③ restructure moved search/export into drawers, added the deck-arrange system, and rewired the surface/present/chrome gates; the adversarial pass covered the new chrome once, but the standing coverage debt plus the new arrange/nav layout math still want a real batch. Swap in any option below at warp — by argument, mood, or coin flip.

## Options

The indexed menu of near-term work, each tagged to its milestone. Turns are drawn from here; weave adds, retires, and re-ranks options as sessions land.

- **O1 (M0) — Sound `src/canvas` internals.**
  `Canvas.tsx`, `RouteGraph.tsx`, and the small `src/renderers` — the last unsounded clusters after the canvasUtils dissolution.

- **O2 (M1) — Excalidraw authoring surface.**
  Embed `@excalidraw/excalidraw` (MIT, React 17–19 peer deps) as a dev-only summoned surface on the app side of the presentation-purity seam. Drawings persist as committed per-slide JSON sidecars through a sibling of the `deckLayoutDevPlugin` writeback; the agent reads a drawing as spec and authors the real slide in code (service-overview is the target register). The editor never ships in any artifact; same pointer-event fencing the deck contract prescribes.

- **O3 (M0) — Derive camera targets instead of storing them.**
  `viewportTargets` and per-frame targets are pure projections `commitLayout` recomputes on every layout change; deriving by memo deletes the stored-copy invariant. Two decisions ride along — whether deck-authored targets stay a kept capability, and whether resize staleness gets fixed. Needs its own browser-evidence pass.

- **O4 (M2) — Scatter persistence posture.**
  The tactile canvas invites setting slides aside like papers on a dining table, but each boot should load decks organized, stacked, and searchable. Decide whether temporary scatter survives a restart — layout persistence may become opt-in or session-scoped.

- **O5 (M3) — Rail-shelf validation batch.**
  The debt the no-TDD experiment left, now grown by the ③ restructure: after-the-fact coverage for `useSurfaces` toggle semantics, `deckNeighbors` spatial picks, the keymap table (incl. arrange `1`–`4`), theme persistence, and the drag-path `persistDeckLayout` write-back; plus the new `arrangeDecksOnCanvas` / `clearRightNeighborsForExpandedDeck` layout math and the non-cyclic cross-deck nav. An adversarial code review ran once over the landed chrome (7 fixes applied); the spec-shaped audit and the coverage batch remain.

- **O6 (M4) — Publish the 0.1 demo decks.**
  Once the repository goes public for the initial release, use GitHub Actions and GitHub Pages to host the demo-deck artifacts shipped with the codebase, then link those live examples from the main README.

- **O7 (M0) — Reorganize the repository as a monorepo.**
  Move the application out of the repository root and establish explicit app, package, deck, tooling, and shared-configuration homes so the tree reads as a monorepo rather than the root of one web application.

- **O8 (M3) — Finish the UI-polish subjective tail.**
  The pass landed functionally; what wants operator-eyes iteration on the live server: ⑤(b)'s active-slide / active-deck indicator styling (nothing glaring, tied to routes and global position), the search/export drawer widths and the two-tab right rail, the winnowed copy's voice, and the freight ethereal score. Plus one decision: a surface persists (hidden) through the presentation scene, so Escape peels the invisible surface before exiting — keep, or make Escape jump straight out of presentation.

## Milestones

High-level and concise; detail lives in the options above.

| #   | Milestone       | Scope                                                                                                                                                        |
| --- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M0  | Cohesion        | Every module taxonomy-true and sounded; stored state either derived or defended.                                                                             |
| M1  | Authoring power | Real presentations shipped routinely; drawing-as-spec input; a reusable slide/style library decks opt into (the `definitions.map(...)` sugar is the embryo). |
| M2  | Scale posture   | Viewport culling, zoom-aware LOD, scatter persistence — the feature-era prerequisites.                                                                       |
| M3  | Control surface | The rail-shelf design pass landed; what remains is its validation batch, then presenter controls.                                                           |
| M4  | Reach           | Capture exports (image, PDF, video) and search-driven cross-deck reuse, if the live artifact earns them.                                                     |

## Ideas

Feature seeds, not yet thought through; weave promotes one to an indexed option when it turns near-term.

- **Scale rendering** — viewport culling (presence) and zoom-aware content LOD (fidelity). Every visible slide renders its full live component at all scales while buried stacked slides skip React content entirely. The layout-space invariant now underpins this — slides are camera-agnostic, so culling can freeze or swap a card without the slide knowing — but culling itself stays deferred (feature-era, M2).

- **Presenter controls** — slide route, viewport, progress, and live edit hooks without crowding the canvas scene. The numbered ribbon and presenter rail were tried and retired; the chain graph is the current answer to route visibility.

- **Playwright as validation surface** — a real browser the agent drives deterministically: screenshots as shared evidence, scripted gestures as repeatable access patterns. Could displace much of the jsdom/Vitest weight and give operator and agent one fast design language for "show me it works." The in-page probe pattern in AGENTS.md is the seed; the in-app Browser pane's limits are the motivation.
