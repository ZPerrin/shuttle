---
kind: roadmap
status: living
updated: 2026-07-21
---
# Roadmap

## Last Turn

The canvas address became the agent's **deterministic control substrate** (O11 landed): semantic params beat coordinates — `?slide=`/`?frame=` center, mount, and settle immediately at fit/target scale, `view=presentation` boots verified, stale ids degrade instead of crashing — with resolution extracted into the pure, unit-tested `resolveAddressIntent` and a dev-only `window.__shuttle` probe (census / address / addressFor) replacing per-session ad-hoc probes. An adversarial seam review plus a live browser matrix caught and fixed four real boot defects green tests missed; the contract's home is AGENTS.md ("Getting anywhere by address"). CLAUDE.md now `@`-imports AGENTS.md — a bare markdown link was never loaded, the root cause of a misplaced spec/plan this session. Gate green throughout (443).

## Next Turn

Suggested: **the hidden canvas-scene copy under presentation (O9a, M1)** — get to the bottom of the double-mount: the canvas scene stays mounted (and rendering) beneath the presentation layer, so every stateful slide runs a second live copy. Promoted 2026-07-21 after it bit an agent live (a drag gesture landed on the hidden copy first); beyond the correctness question (unmount vs freeze) there are likely rendering/perf optimizations to harvest. Swap in any option below at warp — by argument, mood, or coin flip.

## Options

The indexed menu of near-term work, each tagged to its milestone. Turns are drawn from here; weave adds, retires, and re-ranks options as sessions land.

- **O1 (M0) — Sound `src/canvas` internals.**
  `Canvas.tsx`, `RouteGraph.tsx`, and the small `src/renderers` — the last unsounded clusters after the canvasUtils dissolution.

- **O2 (M1) — Excalidraw authoring surface.**
  Embed `@excalidraw/excalidraw` (MIT, React 17–19 peer deps) as a dev-only summoned surface on the app side of the presentation-purity seam. Drawings persist as committed per-slide JSON sidecars through a sibling of the `deckLayoutDevPlugin` writeback; the agent reads a drawing as spec and authors the real slide in code (service-overview is the target register). The editor never ships in any artifact; same pointer-event fencing the deck contract prescribes.

- **O3 (M0) — Derive camera targets instead of storing them.**
  `viewportTargets` and per-frame targets are pure projections `commitLayout` recomputes on every layout change; deriving by memo deletes the stored-copy invariant. Two decisions ride along — whether deck-authored targets stay a kept capability, and whether resize staleness gets fixed (the addressless default boot still frames from mount-time window size — degenerate in a 0×0 automation-pane mount; the address boot now defers, the default path doesn't). Needs its own browser-evidence pass.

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
  Two threads left by the bench-standardization pass. (a) Stateful slides mount **twice** in the presentation scene — the canvas scene stays mounted under the presentation layer, so each bench renders a second, independent copy (its own settings/tint state); inert in practice (hover-gating silences the hidden copy, the presentation layer blocks its clicks) but it means state doesn't carry across the scene flip, and it affects any stateful slide, not just the-lab. Decide whether the canvas scene should unmount (or freeze) under presentation. (b) Bench identity tint and experiment tuning are session-only — reset on reload; make them URL-addressable so a tuned prototype is shareable (the address contract now gives this rails to ride).

- **O10 (M1) — Graduate the chrome prototype.**
  What the drag pass left of standardization: the bench's ChromeSystem is now layout-as-data with drag/join/dock and full color/motion parameterization, so the remaining work is the graduation decision itself — pick the winning feel from the bench knobs (the settings copy-to-clipboard serializes a tuned state) and patch it back into the app's real Rail & Shelf (`global.css`), including whether the app's chrome adopts layout-as-data and the drag gesture or only the tuned skin.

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

- **Playwright as validation surface** — a real browser the agent drives deterministically: screenshots as shared evidence, scripted gestures as repeatable access patterns. Could displace much of the jsdom/Vitest weight and give operator and agent one fast design language for "show me it works." The `window.__shuttle` probe and the address contract are the seed; the in-app Browser pane's limits (frozen timelines, 0×0 mounts, backgrounded tabs) are the motivation.
