---
kind: roadmap
status: living
updated: 2026-07-24
---
# Roadmap

## Last Turn

Six orchestrated subagent waves drew down most of the pre-OSS review in one session (24 file-disjoint units, each wave gate-checked and adversarially reviewed before commit): all four A-section bugs, the packaging batch (LICENSE, metadata, audit overrides to zero, SECURITY/CONTRIBUTING/CODE_OF_CONDUCT, biome in the gate, CI), every D-section sweep (vocabulary, theme literals, helper dedup, derived constants, CSS contract, type freeze, deck ergonomics), the dead-code prune, and five structurals (C7 endpoint kit, C4 drag extraction, C5 deckLayout split, C8 DrawingSurface split, C6's chromeTypes step, C9/C10). Gate went 519 → 590. The adversarial passes earned their keep each wave: dark-theme regressions in the literal sweep, a weakened exportClient error boundary, frontmatter on the GitHub community files. A follow-on turn landed O7: the app moved to `webapp/` (pure git-mv, history preserved), root holds only orientation and content, no root npm shim — decks/ and dist/ stay at root by decision (content-first layout; dist churn deferred to O6). The gate/lint/dev-server tooling explicitly covers both `webapp/src` and `decks/`.

## Next Turn

Suggested: **operator validation of the draw-down, then the reserved decisions** — the landed waves carry flagged calls to ratify (MIT license, version 0.1.0, engines/CI on Node 24, `SlideComponentProps` deleted, Stop registered in the taxonomy, App Chrome row documents `webapp/src/app/`, `APP_CHROME_SAFE_AREA` left literal, README's own frontmatter question) B2 is decided: ship with the demo decks, no history rewrite for now; the committed dist/ artifacts leave git when O6's CI/Pages publishing replaces them. After that, O10's remaining core: the C1 CanvasScene decomposition with C2/C3 and the F1 test split — one operator-validated session each. Swap in any option below at warp.

## Options

The indexed menu of near-term work, each tagged to its milestone. Turns are drawn from here; weave adds, retires, and re-ranks options as sessions land.

- **O10 (M0) — Finish the pre-OSS draw-down.**
  [reviews/2026-07-23-pre-oss-codebase-review.md](reviews/2026-07-23-pre-oss-codebase-review.md) is the work-list; batches ①②④ and most of ③ landed in the six-wave session (see Last Turn). Remaining: the **C1 CanvasScene decomposition** (six hook seams, F1's App.test split rides along, O3's camera-target derivation is its natural vehicle), **C2 deck-focus atom**, **C3 search-state single owner**, `ChromeSystem` component split (C6 step 2), and the remaining operator ratifications — license/Node-24/type-freeze, wheel-over-card gesture ownership. B2 decided 2026-07-24: no rewrite; dist/ artifacts exit git with O6. Absorbed O1.

- **O2a (M1) — Excalidraw template follow-ups.**
  The tail the landed template left: decide whether the drawn register replaces the hand-coded `service-overview` deck (kept as reference until then); optionally bound the author overlay to the slide's letterboxed rect in the presentation scene so its chrome corner is pixel-coincident with preview's (currently offset by the letterbox delta); and the upstream idea — Excalidraw's OSS API exposes no context-menu/selection-palette extension, so a "bind to slides" entry there means an upstream patch or a maintained fork, neither taken lightly.

- **O3 (M0) — Derive camera targets instead of storing them.**
  `viewportTargets` and per-frame targets are pure projections `commitLayout` recomputes on every layout change; deriving by memo deletes the stored-copy invariant. Two decisions ride along — whether deck-authored targets stay a kept capability, and whether resize staleness gets fixed (the addressless default boot still frames from mount-time window size — degenerate in a 0×0 automation-pane mount; the address boot now defers, the default path doesn't). Needs its own browser-evidence pass.

- **O4 (M2) — Scatter persistence posture.**
  The tactile canvas invites setting slides aside like papers on a dining table, but each boot should load decks organized, stacked, and searchable. Decide whether temporary scatter survives a restart — layout persistence may become opt-in or session-scoped.

- **O5 (M3) — Rail-shelf validation batch.**
  The debt the no-TDD experiment left, now grown by the ③ restructure and the O10 graduation: after-the-fact coverage for `useSurfaces` toggle semantics, the keymap table, theme persistence, and the drag-path `persistDeckLayout` write-back (`deckNeighbors` graduated out of this list — it gained a real suite with the extent-gap fix). The graduated `webapp/src/chrome/` carries real unit tests (chromeDrag, chromeLayout, chromeLayoutStore, movableChrome, useChromeDrag, chromeCss contract), but the animation-critical logic is unproven: the two-frame **prime**, `useChromeLayout` persist/reset, the `panelSize`→strip-drawer depth mapping, and the strip cross-axis alignment. These are exactly the class the frozen Browser pane can't verify live — the standing motivation for the Playwright idea below.

- **O6 (M4) — Publish the 0.1 demo decks.**
  Once the repository goes public for the initial release, use GitHub Actions and GitHub Pages to host the demo-deck artifacts, then link those live examples from the main README. When that lands, it also closes the review's B2: stop committing `dist/` artifacts, `.gitignore` the folder, and drop the tracked copies — deck *content* still ships in the repo; only the built blobs move to Pages. (History rewrite declined 2026-07-24 — the existing ~20 MB rides, no further growth once Pages takes over.)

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
