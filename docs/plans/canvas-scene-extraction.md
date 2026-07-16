---
kind: plan
status: living
updated: 2026-07-15
---
# CanvasScene extraction

Give the canvas scene a body. `PresentationScene` is a component; the canvas scene is 18 `useState` hooks smeared through `App.tsx` (~1,760 lines). Extract `CanvasScene` into `src/scenes/` so App becomes boot, address, and the scene flip.

## Target shape

- `App` keeps: registry boot, canvas-address parse (boot-only) and URL sync, `view=presentation` flip, deck resolution.
- `CanvasScene` owns: viewport controller, deck expansion/stack state, slide drag persistence wiring, search/palette/summon state (or these stay App chrome — decide at the seam, not before), attention point, camera flights.
- State gets an owner per the doctrine: component-local hooks or a `useCanvasSceneState` composite — no loose state.
- `canvasUtils` is already the scene's model; it moves only if the import graph says so.

## Method

- Incremental: one state cluster per commit, full gate (`npx tsc -b && npm test`) each step, browser evidence loop running throughout.
- `App.test.tsx` is the harness and the acceptance criterion: behavior identical, tests unmodified (rename-only edits excepted).
- Bisection story matters: no drive-by refactors in extraction commits.

## Known hazards (from the taxonomy-pass soundings)

- Closure coupling: handlers read many state slices; extraction changes capture timing. Watch stale-closure bugs around `presentedSlideId` and drag classification.
- Canvas addresses parse at boot only; `pushState` does nothing — renavigate to change state in browser checks.
- Camera flights animate through `useViewportController`'s rAF; keep App-level assertions synchronous through the reduced-motion seam.
- StrictMode double-effects are dev-only; verify resource-owning effects on the dev surface, not the artifact.
