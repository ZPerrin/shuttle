---
kind: roadmap
status: living
updated: 2026-07-24
---
# Roadmap

## Last Turn

The deck-creation workflow landed end to end: one deterministic scaffold kit with two mouths — the `N` Create surface and `npm run new` — stamping three templates (blank / test bench / diagram) with a brief-as-ticket fill-in loop, immediate fs persistence, and git as the durability boundary. Structural riders: the bench graduated as **Test Bench** into `webapp/src/slides`, corpus assertions derive from the registry, per-deck shape tests colocated, five decks carry stamp anchors, authoring chrome (Create + Export palette) folds out of production builds, and the dev watcher now covers the out-of-root `decks/` tree. Ten subagent tasks, two adversarial reviews that caught seven real defects green gates couldn't see, gate 590 → 652.

## Next Turn

Suggested: **O6 — publish the 0.1 demo decks** (promoted 2026-07-24 by operator direction; may partially fold into the in-flight 0.1 polish turn). GitHub Actions + Pages hosting for the demo-deck artifacts, README links to the live examples, and the B2 close-out: untrack `dist/`, `.gitignore` it, deck content stays in-repo. O10's remaining core (C1 decomposition + F1 App.test split) stays queued behind it.

## Options

The indexed menu of near-term work, each tagged to its milestone. Turns are drawn from here; weave adds, retires, and re-ranks options as sessions land.

- **O10 (M0) — Finish the pre-OSS draw-down.**
  [reviews/2026-07-23-pre-oss-codebase-review.md](reviews/2026-07-23-pre-oss-codebase-review.md) is the work-list; batches ①②④ and most of ③ landed in the six-wave session (see Last Turn). Remaining: the **C1 CanvasScene decomposition** (six hook seams, F1's App.test split rides along, O3's camera-target derivation is its natural vehicle), **C2 deck-focus atom**, **C3 search-state single owner**, `ChromeSystem` component split (C6 step 2), and the remaining operator ratifications — license/Node-24/type-freeze, wheel-over-card gesture ownership, and the `/__shuttle/*` dev-endpoint family's inherited localhost-CORS posture (any localhost page can POST; scaffold now writes executable `.tsx`, so the family deserves an explicit decision). B2 decided 2026-07-24: no rewrite; dist/ artifacts exit git with O6. Absorbed O1.

- **O2a (M1) — Excalidraw template follow-ups.**
  The tail the landed template left: optionally bound the author overlay to the slide's letterboxed rect in the presentation scene so its chrome corner is pixel-coincident with preview's (currently offset by the letterbox delta); and the upstream idea — Excalidraw's OSS API exposes no context-menu/selection-palette extension, so a "bind to slides" entry there means an upstream patch or a maintained fork, neither taken lightly.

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

- **O12 (M1) — Deletion that plays well with persistence.**
  The Create surface's inverse: delete a slide or deck from the app (and the CLI) through the same posture — a dev-endpoint write, immediate on disk, git as the undo story. A slide deletion is an anchored-append in reverse (index entry, shape-test id, component file); a deck deletion also clears the two authored rosters (`CANVAS_DECK_ORDER`, the anchored-decks list), the layout sidecar, and any README/taxonomy mention. Decide the gesture (and whether the endpoint refuses decks with uncommitted work, leaning on git status as the safety rail).

- **O9 (M1) — the-lab bench follow-ups.**
  Two threads left by the bench-standardization pass. (a) Stateful slides mount **twice** in the presentation scene — the canvas scene stays mounted under the presentation layer, so each bench renders a second, independent copy (its own settings/tint state); inert in practice (hover-gating silences the hidden copy, the presentation layer blocks its clicks) but it means state doesn't carry across the scene flip, and it affects any stateful slide, not just the-lab. Decide whether the canvas scene should unmount (or freeze) under presentation. (b) Bench identity tint and experiment tuning are session-only — reset on reload; make them URL-addressable so a tuned prototype is shareable (the address contract now gives this rails to ride).

## Milestones

High-level and concise; detail lives in the options above.

| #   | Milestone       | Scope                                                                                                                                                        |
| --- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M0  | Cohesion        | Every module taxonomy-true and sounded; stored state either derived or defended.                                                                             |
| M1  | Authoring power | Real presentations shipped routinely; drawing-as-presentation authoring (the Excalidraw register, landed); a reusable slide/style library decks opt into (the template system — blank / test bench / diagram — landed 2026-07-24 as its spine). |
| M2  | Scale posture   | Viewport culling, zoom-aware LOD, scatter persistence — the feature-era prerequisites.                                                                       |
| M3  | Control surface | The rail-shelf design pass landed; what remains is its validation batch, then presenter controls.                                                           |
| M4  | Reach           | Capture exports (image, PDF, video) and search-driven cross-deck reuse, if the live artifact earns them.                                                     |

## Ideas

Feature seeds, not yet thought through; weave promotes one to an indexed option when it turns near-term.

- **Scale rendering** — viewport culling (presence) and zoom-aware content LOD (fidelity). Every visible slide renders its full live component at all scales while buried stacked slides skip React content entirely. The layout-space invariant now underpins this — slides are camera-agnostic, so culling can freeze or swap a card without the slide knowing — but culling itself stays deferred (feature-era, M2).

- **Presenter controls** — slide route, viewport, progress, and live edit hooks without crowding the canvas scene. The numbered ribbon and presenter rail were tried and retired; the chain graph is the current answer to route visibility.

- **Cross-deck composition** (seeded 2026-07-24) — compose a deck using slides borrowed from other decks as reference points, leveraging the route machinery: abstract routing enough that a composed deck still renders on the canvas and behaves as an individual deck while arbitrarily borrowing routed slides. The 0.1 polish spec's route-based diagram drill-down (P6) is the deliberate first seed — packaging must keep borrowed-slide routing intact in exported artifacts (all-inclusive: borrowed cargo packs too). Undecided visual seed: mark borrowing on the canvas scene (dotted route lines into the lending deck, or similar).

- **Playwright as validation surface** — a real browser the agent drives deterministically: screenshots as shared evidence, scripted gestures as repeatable access patterns. Could displace much of the jsdom/Vitest weight and give operator and agent one fast design language for "show me it works." The `window.__shuttle` probe and the address contract are the seed; the in-app Browser pane's limits (frozen timelines, 0×0 mounts, backgrounded tabs) are the motivation.
