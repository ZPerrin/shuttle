---
kind: roadmap
status: living
updated: 2026-07-23
---
# Roadmap

## Last Turn

A five-pass senior-engineer review swept the whole application ahead of the open-source release, distilled into [reviews/2026-07-23-pre-oss-codebase-review.md](reviews/2026-07-23-pre-oss-codebase-review.md). Verdict: unusually healthy, with debt concentrated in four places (the `CanvasScene` god component, dev-endpoint boilerplate, vocabulary drift, packaging gaps) — plus four small bugs, two of them violations of our own documented invariants (`DiagramSlide` does screen-space math under canvas scale; the drill-down modal yields Space/PageDown to the artifact keymap). Gate 519, no code changed.

## Next Turn

Suggested: **draw down the pre-OSS review (O10, M0)** — one sequencing pass per session, operator validating between passes. First up is the review's "now" batch: the four A-section bug fixes plus the small deletions (SlideRenderer collapse, keybinding table, dead exports/CSS). Swap in any option below at warp — by argument, mood, or coin flip.

## Options

The indexed menu of near-term work, each tagged to its milestone. Turns are drawn from here; weave adds, retires, and re-ranks options as sessions land.

- **O10 (M0) — Draw down the pre-OSS review.**
  [reviews/2026-07-23-pre-oss-codebase-review.md](reviews/2026-07-23-pre-oss-codebase-review.md) is the work-list; its sequencing section is the plan — one pass per session, operator validating after each: ① the four bug fixes plus small deletions, ② release packaging (license, the dist-artifact/history decision, CI/lint), ③ the structural refactors staged (endpoint kit → CanvasScene hooks → deck-focus atom → Canvas drag extraction → ChromeSystem/DrawingSurface splits), ④ single-pass sweeps (vocabulary, theme literals, helper dedup, derived constants). Absorbs O1 (sound `src/canvas` internals — the review's C4/C5/C9/D4/D5 are its concrete work-list). Several passes carry operator decisions flagged in the doc: license choice, dist history rewrite, "stop" vocabulary, wheel-over-card gesture ownership.

- **O2a (M1) — Excalidraw template follow-ups.**
  The tail the landed template left: decide whether the drawn register replaces the hand-coded `service-overview` deck (kept as reference until then); optionally bound the author overlay to the slide's letterboxed rect in the presentation scene so its chrome corner is pixel-coincident with preview's (currently offset by the letterbox delta); and the upstream idea — Excalidraw's OSS API exposes no context-menu/selection-palette extension, so a "bind to slides" entry there means an upstream patch or a maintained fork, neither taken lightly.

- **O3 (M0) — Derive camera targets instead of storing them.**
  `viewportTargets` and per-frame targets are pure projections `commitLayout` recomputes on every layout change; deriving by memo deletes the stored-copy invariant. Two decisions ride along — whether deck-authored targets stay a kept capability, and whether resize staleness gets fixed (the addressless default boot still frames from mount-time window size — degenerate in a 0×0 automation-pane mount; the address boot now defers, the default path doesn't). Needs its own browser-evidence pass.

- **O4 (M2) — Scatter persistence posture.**
  The tactile canvas invites setting slides aside like papers on a dining table, but each boot should load decks organized, stacked, and searchable. Decide whether temporary scatter survives a restart — layout persistence may become opt-in or session-scoped.

- **O5 (M3) — Rail-shelf validation batch.**
  The debt the no-TDD experiment left, now grown by the ③ restructure and the O10 graduation: after-the-fact coverage for `useSurfaces` toggle semantics, the keymap table, theme persistence, and the drag-path `persistDeckLayout` write-back (`deckNeighbors` graduated out of this list — it gained a real suite with the extent-gap fix). The graduated `src/chrome/` carries real unit tests (chromeDrag, chromeLayout, chromeLayoutStore, movableChrome, useChromeDrag, chromeCss contract), but the animation-critical logic is unproven: the two-frame **prime**, `useChromeLayout` persist/reset, the `panelSize`→strip-drawer depth mapping, and the strip cross-axis alignment. These are exactly the class the frozen Browser pane can't verify live — the standing motivation for the Playwright idea below.

- **O6 (M4) — Publish the 0.1 demo decks.**
  Once the repository goes public for the initial release, use GitHub Actions and GitHub Pages to host the demo-deck artifacts shipped with the codebase, then link those live examples from the main README.

- **O7 (M0) — Reorganize the repository as a monorepo.**
  Move the application out of the repository root and establish explicit app, package, deck, tooling, and shared-configuration homes so the tree reads as a monorepo rather than the root of one web application.

- **O8 (M3) — Finish the UI-polish subjective tail.**
  The pass landed functionally; what wants operator-eyes iteration on the live server: ⑤(b)'s active-slide / active-deck indicator styling (nothing glaring, tied to routes and global position), the winnowed copy's voice, and the freight ethereal score. (Drawer sizing and the right-rail composition were resolved in the O10 graduation — per-item `panelSize` and the operator-set default arrangement.) Plus one decision: a surface persists (hidden) through the presentation scene, so Escape peels the invisible surface before exiting — keep, or make Escape jump straight out of presentation.

- **O9 (M1) — the-lab bench follow-ups.**
  Two threads left by the bench-standardization pass. (a) Stateful slides mount **twice** in the presentation scene — the canvas scene stays mounted under the presentation layer, so each bench renders a second, independent copy (its own settings/tint state); inert in practice (hover-gating silences the hidden copy, the presentation layer blocks its clicks) but it means state doesn't carry across the scene flip, and it affects any stateful slide, not just the-lab. Decide whether the canvas scene should unmount (or freeze) under presentation. (b) Bench identity tint and experiment tuning are session-only — reset on reload; make them URL-addressable so a tuned prototype is shareable (the address contract now gives this rails to ride).

## Milestones

High-level and concise; detail lives in the options above.

| #   | Milestone       | Scope                                                                                                                                                        |
| --- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M0  | Cohesion        | Every module taxonomy-true and sounded; stored state either derived or defended.                                                                             |
| M1  | Authoring power | Real presentations shipped routinely; drawing-as-presentation authoring (the Excalidraw register, landed); a reusable slide/style library decks opt into (`DiagramSlide` and the `definitions.map(...)` sugar are the embryos). |
| M2  | Scale posture   | Viewport culling, zoom-aware LOD, scatter persistence — the feature-era prerequisites.                                                                       |
| M3  | Control surface | The rail-shelf design pass landed; what remains is its validation batch, then presenter controls.                                                           |
| M4  | Reach           | Capture exports (image, PDF, video) and search-driven cross-deck reuse, if the live artifact earns them.                                                     |

## Ideas

Feature seeds, not yet thought through; weave promotes one to an indexed option when it turns near-term.

- **Scale rendering** — viewport culling (presence) and zoom-aware content LOD (fidelity). Every visible slide renders its full live component at all scales while buried stacked slides skip React content entirely. The layout-space invariant now underpins this — slides are camera-agnostic, so culling can freeze or swap a card without the slide knowing — but culling itself stays deferred (feature-era, M2).

- **Presenter controls** — slide route, viewport, progress, and live edit hooks without crowding the canvas scene. The numbered ribbon and presenter rail were tried and retired; the chain graph is the current answer to route visibility.

- **Playwright as validation surface** — a real browser the agent drives deterministically: screenshots as shared evidence, scripted gestures as repeatable access patterns. Could displace much of the jsdom/Vitest weight and give operator and agent one fast design language for "show me it works." The `window.__shuttle` probe and the address contract are the seed; the in-app Browser pane's limits (frozen timelines, 0×0 mounts, backgrounded tabs) are the motivation.
