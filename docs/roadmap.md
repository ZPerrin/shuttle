---
kind: roadmap
status: living
updated: 2026-07-24
---
# Roadmap

## Last Turn

The 0.1 polish turn: nine grounded pain points from the operator's dump, decomposed into seven waves of parallel subagents. The canvas now boots to a grid of every deck at fit-all framing, and arrangement is a property of the canvas rather than of how you arrived. The diagram drill-down rides the route instead of a modal — one shared corridor reducer driven by both hosts, proven in the dev app and in a compiled artifact — and `drawn-overview` became the 0.1 demo, drilling into spectra, facet and freight with borrowed cargo that packs and transcodes as it would at home. `?draw=` and `DrilldownModal` retired; the dev server answers to `localhost` and its write endpoints refuse cross-origin and rebinding callers; `]`/`[`/`T` bound; deck CSS off viewport units behind a contract test; Spectra's Life slide went from 128ms a frame to under 10. Every wave's opus review found defects green gates could not see. Gate 652 → 743.

Superseded — the deck-creation workflow landed end to end: one deterministic scaffold kit with two mouths — the `N` Create surface and `npm run new` — stamping three templates (blank / test bench / diagram) with a brief-as-ticket fill-in loop, immediate fs persistence, and git as the durability boundary. Structural riders: the bench graduated as **Test Bench** into `webapp/src/slides`, corpus assertions derive from the registry, per-deck shape tests colocated, five decks carry stamp anchors, authoring chrome (Create + Export palette) folds out of production builds, and the dev watcher now covers the out-of-root `decks/` tree. Ten subagent tasks, two adversarial reviews that caught seven real defects green gates couldn't see, gate 590 → 652.

## Next Turn

**O14 — the Safari diagram-zoom stutter** (promoted 2026-07-25 by operator direction, ahead of O6). Teammates will author as well as view, and this is glaringly visible in the surface they author through. Take it with a Safari in front of you; it cannot be reproduced in the harness browser, and four speculative fixes made it worse before that was accepted.

Then: **O6 — publish the 0.1 demo decks.** It did not fold into the polish turn, and it now has a lead artifact it lacked before: `drawn-overview` drills into three other decks and packs their cargo, so one self-contained HTML is the demo the README should open with. GitHub Actions + Pages hosting, README links, and the B2 close-out: untrack `dist/`, `.gitignore` it, deck content stays in-repo.

Riding with it, small and operator-facing: **pick a slide-card treatment** from the-lab's bench (P7 — two candidates built and screenshotted, awaiting a choice; their active indicators need sizing that survives the canvas transform before either ships), and the settings-tab mnemonic decision (a tab renders its icon or its label, never both). O10's remaining core (C1 decomposition + F1 App.test split) stays queued behind.

## Options

The indexed menu of near-term work, each tagged to its milestone. Turns are drawn from here; weave adds, retires, and re-ranks options as sessions land.

- **O10 (M0) — Finish the pre-OSS draw-down.**
  [reviews/2026-07-23-pre-oss-codebase-review.md](reviews/2026-07-23-pre-oss-codebase-review.md) is the work-list; batches ①②④ and most of ③ landed in the six-wave session (see Last Turn). Remaining: the **C1 CanvasScene decomposition** (six hook seams, F1's App.test split rides along, O3's camera-target derivation is its natural vehicle), **C2 deck-focus atom**, **C3 search-state single owner**, `ChromeSystem` component split (C6 step 2), and the remaining operator ratifications — license/Node-24/type-freeze, wheel-over-card gesture ownership, — the CORS posture is **closed** (2026-07-25): every `/__shuttle/*` write endpoint refuses a present-but-mismatched `Origin` while absent-Origin callers pass, and the check pins loopback so a DNS-rebinding request whose Origin and Host agree cannot self-validate. B2 decided 2026-07-24: no rewrite; dist/ artifacts exit git with O6. Absorbed O1.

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

- **O14 (M3) — The Safari diagram-zoom stutter.**
  In **Safari only**, pinch-zooming the diagram preview steps and stutters instead of gliding. Panning is fine; zoom is fine everywhere else, including the canvas scene in the same browser and the same slide presented in the presentation scene. The harness browser is Chromium and does not reproduce it — this needs a Safari.

  **The discriminating repro (operator's, and it is the good one):** the stutter tracks the **bounding box of the drawn content**, not the shapes. Cursor inside that (invisible) box ⇒ choppy; outside it, in the blank area of the same canvas ⇒ smooth. That is what makes it feel intermittent — it depends where the pointer happens to sit.

  **Already ruled out, at some cost — do not re-derive:**
  - *Event plumbing.* The canvas scene and the diagram call the same `zoomFactorForDelta` over the same events; the canvas is smooth in Safari. Whatever differs is not what reaches the handler.
  - *Sensitivity and the delta clamp.* Same function, same constants, smooth on the canvas. Tuning them (twice) changed nothing.
  - *The `:hover` affordance on bound groups* (`drop-shadow` + transform on a 0.18s transition, plausibly thrashing as shapes slide past a stationary cursor). Freezing it during a gesture did **not** help, and regressed Chromium — a flickering white halo on every deck. Reverted; the negative result is the useful part, and the bounding-box repro is consistent with it, since the box is not where `:hover` lives.

  **Where to look next:** hit-testing or paint cost over the SVG's own box in WebKit — the box is the SVG element's extent, not any group's. Note the reference implementation is in-tree: Excalidraw's authoring surface, one click away in the same slide, is smooth in the same browser on the same drawing.

  **Rider that constrains any fix** (learned by breaking it): Safari's pinch must be both *claimed and driven*. Leaving `gesturestart`/`gesturechange`/`gestureend` unclaimed lets Safari run its page zoom and tab overview over the top; claiming them without driving zoom kills zoom outright, because preventing the gesture default also suppresses the ctrl+wheel Safari would otherwise synthesize. And never stand the wheel handler down mid-gesture — the gesture stream alone is sparser, and that asymmetry was itself a stepping bug (`attachPinchGestures`, `webapp/src/canvas/wheelGesture.ts`).

- **O13 (M2) — Canvas selection, and the gesture half that pays for it.**
  Marquee selection on the canvas scene, Excalidraw-style: drag on empty background draws a rubber band, and a selected set becomes the subject of bulk actions. Deferred deliberately until it has a consumer — **O12's deletion is the natural one** (select a slide or a whole deck, delete with confirmation), and selection built without a consumer is a guess at its own semantics. Two costs are already scouted. (a) **There is no selection concept in the tree at all** — `CanvasSubject` tracks exactly one `activeSlideId`; a set, its styling, and its semantics are all new. (b) **Drag-on-empty currently pans** (`useCanvasGestures.ts:52-89`, pinned by `useCanvasGestures.test.tsx:19`), which is exactly the gesture a marquee wants, so pan has to move to space-held drag and middle-button drag — neither exists today (no `event.button` handling anywhere, no Space in the keymap). The two-finger/pinch wheel work landing separately supplies the trackpad half of that relocation, so a mouse-only user is what remains. Rider decision it forces: `DiagramSlide` owns its own pointer gestures and `stopPropagation`s them, so the same card-versus-canvas ownership question O10 tracks for the wheel applies to drag.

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

- **One geometry for cards and the presentation** (measured 2026-07-25) — a canvas card composes at a fixed 960×540 while the presentation surface composes at the window, and every deck's `clamp(min-rem, N·cq, max-rem)` is already pinned at its rem ceiling by ~920cqw, so type renders at the same absolute pixels in both and reads ~1.85× larger relative to the card. freight was dense enough to collide and is fixed in its own stylesheet with a short-container block; the other five decks measure clean, so this is a class of latent fragility rather than a live bug. The specced fix was design-resolution contain-fit on the card (a static `transform: scale()`, the operator's "portal" in its cheap form); it was retired on this evidence and is the answer if the class ever needs solving. Container queries on height are the cheaper per-deck alternative already proven in freight.

- **Playwright as validation surface** — a real browser the agent drives deterministically: screenshots as shared evidence, scripted gestures as repeatable access patterns. Could displace much of the jsdom/Vitest weight and give operator and agent one fast design language for "show me it works." The `window.__shuttle` probe and the address contract are the seed; the in-app Browser pane's limits (frozen timelines, 0×0 mounts, backgrounded tabs) are the motivation.
