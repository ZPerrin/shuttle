---
kind: plan
status: living
updated: 2026-07-15
---
# CanvasScene extraction

Give the canvas scene a body. `PresentationScene` is a component; the canvas scene was 18 state hooks smeared through `App.tsx` (~1,760 lines). Extract `CanvasScene` into `src/scenes/` so App becomes boot, address, and the scene.

## Landed (2026-07-15, feature/canvas-scene-extraction)

- Pure layout helpers moved to `canvasUtils` beside the arrange/route family; `extractSearchableText` joined Search. The per-slide target helper became `viewportTargetsForEachSlide` to break the one-letter collision with `viewportTargetForSlides`.
- The layout atom (slides / viewportTargets / frames) writes only through `commitLayout(nextSlides)` — derived targets and frame targets recompute in the same commit.
- `CanvasScene` lives in `src/scenes/CanvasScene.tsx`. App keeps registry boot, deck resolution, the boot-only address parse (handed down as `initialAddress`), and the debounced URL sync fed by the scene's `onAddressChange` report (`CanvasSceneAddress`).
- The subject atom (slide, source deck, frame, route index, presented slide, hovered deck) is one `CanvasSubject` state written only through `patchSubject`; route-removal survivor handoff is one `subjectAfterRouteRemoval` patch builder.
- Method held: one cluster per commit, full gate each step, `App.test.tsx` unmodified, browser evidence on the structural commits.

## Decisions made at the seam

- Command dispatch and the chrome overlays (AppChrome, Search, palette, summon) stay scene-owned: every command manipulates scene state and App retains none. They hoist only when a second interactive scene needs shared chrome.
- The presentation overlay renders inside the canvas scene (dismissal returns to the canvas behind it); App's `view=presentation` responsibility is the address round-trip, which it owns via parse + URL sync.
- State ownership doctrine held: two atoms, one write path each — `commitLayout` for layout, `patchSubject` for subject.

## Filed, not built

- `viewportTargets` and frame targets are pure projections of slides stored as state; deriving them via memo would delete the invariant entirely. Behavior-adjacent — needs its own verification pass.
- The scene renders every slide on the canvas (46 today). Fine at this corpus; viewport culling becomes worth it as the deck corpus grows. Revisit before overview drags feel heavy.
- Three window-size functions (`viewportSize`, `canvasViewportSize`, `searchPreviewViewportSize`) encode model-space vs visible-space asymmetries; consolidating them needs a browser-evidence pass per call site.
- `CanvasScene.tsx` is ~1,600 lines but cohesive; split further only when a feature or second scene forces it.

## Known hazards (kept for future passes)

- Canvas addresses parse at boot only; `pushState` does nothing — renavigate to change state in browser checks.
- Camera flights animate through `useViewportController`'s rAF; keep App-level assertions synchronous through the reduced-motion seam.
- StrictMode double-effects are dev-only; verify resource-owning effects on the dev surface, not the artifact.
