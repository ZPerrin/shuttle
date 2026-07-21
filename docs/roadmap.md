---
kind: roadmap
status: living
updated: 2026-07-21
---
# Roadmap

## Last Turn

The chrome bench's tabs became **draggable**: chrome placement is now per-pane **layout-as-data** (`chromeLayout.ts` rail specs + pure movers; the retired `standard`-variant branches pruned), and a grip-drag gesture (`useChromeDrag` + the pure `resolveDrop` geometry) joins a tab into a rail's run (merging converts the target to a ride-along strip, previewed by an accent outline + insertion spacer), docks it as a detached rail on any edge (dashed outline), or snaps it back home. Every tab is first-class — the zoom cluster left its float for its own rail, keeping its skin on every edge — and the settings drawers grew a Drag & snap group (thresholds + a drag on/off radio) and per-pane Chrome-color override pickers. A stale empty-route layout sidecar that silently killed the deck's slide navigation was removed and guarded against. Gate green throughout (422).

## Next Turn

Suggested: **codify URL pathing as the agent's review instrument (O11, M1)** — the operator named this after watching the drag session's agent burn most of its browser time on navigation: make canvas addresses a supported, documented way to land anywhere in the app (scene support included), so an agent reviews by deep link instead of by search-and-pan. Swap in any option below at warp — by argument, mood, or coin flip.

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

- **O9 (M1) — the-lab bench follow-ups.**
  Two threads left by the bench-standardization pass. (a) Stateful slides mount **twice** in the presentation scene — the canvas scene stays mounted under the presentation layer, so each bench renders a second, independent copy (its own settings/tint state); inert in practice (hover-gating silences the hidden copy, the presentation layer blocks its clicks) but it means state doesn't carry across the scene flip, and it affects any stateful slide, not just the-lab. Decide whether the canvas scene should unmount (or freeze) under presentation. (b) Bench identity tint and experiment tuning are session-only — reset on reload; candidate to make URL-addressable like the rest of canvas state, so a tuned prototype is shareable.

- **O10 (M1) — Graduate the chrome prototype.**
  What the drag pass left of standardization: the bench's ChromeSystem is now layout-as-data with drag/join/dock and full color/motion parameterization, so the remaining work is the graduation decision itself — pick the winning feel from the bench knobs (the settings copy-to-clipboard serializes a tuned state) and patch it back into the app's real Rail & Shelf (`global.css`), including whether the app's chrome adopts layout-as-data and the drag gesture or only the tuned skin.

- **O11 (M1) — URL pathing as the agent's review instrument.**
  Operator-named after the drag session: the agent spent much of its browser time on navigation because canvas addresses aren't a supported entry path — `?slide=` alone doesn't recenter, the `x`/`y`/`scale` translation semantics are underivable from outside, slide content virtualizes out unless the viewport frames it, and scene support (`view=presentation`) is unverified. Codify the address contract with a review lens: any slide/frame/scene reachable by one documented deep link that centers, mounts, and settles deterministically (animations skippable), documented in AGENTS.md as the standing way an agent gets where it needs to be.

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
