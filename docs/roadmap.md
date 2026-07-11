---
kind: roadmap
status: living
updated: 2026-07-11
---
# Shuttle Roadmap

## Now

- Decks are first-class filesystem folders under `decks/<id>/` (a `deck.meta.json` sidecar plus an `index.ts` of scenes/camera/route), discovered by `src/decks/registry.ts` via `import.meta.glob`. The workbench automatically composes every registered deck into the global stage, while `npm run export -- <deck-id>` still emits a self-contained single-deck bundle. See [specs/2026-07-06-deck-packaging-design.md](specs/2026-07-06-deck-packaging-design.md).
- The `demo` deck now ships its five showcase scenes — thesis (pointer-reactive title), compounding (live SVG model), explorable cohort data, token playground, and generative field — each a `custom`-kind scene with a co-located interactive component + CSS under `decks/demo/scenes/`. Built per [specs/2026-07-06-showcase-deck-design.md](specs/2026-07-06-showcase-deck-design.md); execution plan at [plans/2026-07-07-showcase-deck.md](plans/2026-07-07-showcase-deck.md).
- The global stage starts decks as vertically separated collapsed stacks with a consistent three-card silhouette, independent of deck size. A collapsed deck drags as one tactile object; hover or activation establishes the contextual deck, and `S` expands only that deck without joining neighboring routes. Buried slide bodies are not rendered until their deck expands. The workbench chrome reports the active or hovered deck and its local slide position.
- The polish pass grounded the camera: focus/zoom/reset moves fly with easing (`useViewportController` cancels flights on gestures and honors reduced motion), the backdrop grid pans/zooms with the viewport (`src/canvas/grid.ts`), and the stage animates in. `O` summons live global slide search over visible authored slide copy, previews move the camera and highlight matching text, and Up/Down/Enter cycle through matches. Non-interactive slide surfaces open the fullscreen stage at every zoom band while embedded controls retain their native behavior. The command palette remains searchable, Escape peels overlays in context, and each deck retains its declared route.
- The route is a directed graph with physicality: slides are the nodes (dashed, flow-drifting edges card to card — the numbered ribbon and earlier presenter rail were tried and retired), dragging a card on the zoomed-out map reorders with a live preview and ghost slot, pulling it past the tether strains and snaps its edges (Field-style burst) so the chain closes ranks and the card orphans with a dashed shell, and dropping a framed orphan near the chain splices it back in wherever it lands. `[` / `]` and the palette reorder through the same commit path. Route edits stay session-local until the write-back slice. See [specs/2026-07-08-chain-graph-orphaning-design.md](specs/2026-07-08-chain-graph-orphaning-design.md).
- Follow-ups the packaging and global-stage slices deliberately deferred: prune the scene kinds the demo does not use (once its kind usage is fixed), the single-file `--inline` export, zoom-aware rendering beyond collapsed-deck elision, and File System Access API write-back so the UI can persist deck structure.

## Ideas

- Infinite canvas as a presentation surface, with authored camera paths rather than only left-to-right slides.
- Material-inspired design language that borrows clarity and token discipline without making every presentation feel like an app dashboard.
- Scene components that can host charts, simulations, embedded tools, code-generated visuals, and narrative panels.
- Project one scene definition into both the infinite-canvas map and a fullscreen HTML stage before adding snapshots or animation bridges.
- Author camera routes as data first, then promote repeated route patterns into timeline or presenter controls.
- Canonical canvas slide layouts should keep a 16:9 authoring footprint while fullscreen presentation remains responsive.
- Keep scene, frame, deck layout, view mode, camera position, and zoom independently addressable so stage/canvas transitions can preserve shared context.
- Add browser verification scripts once the manual loop repeats: desktop/narrow screenshots, basic control dispatch, and layout checks.
- Use each `weave` closeout to review `warp`, `weave`, and `weft` friction, then graduate repeated setup, review, or merge checks into scripts.
- Presenter controls that expose route, camera, progress, and live edit hooks without crowding the canvas.
- A small harness of scripts and skills that can generate, inspect, and tune presentation artifacts through the browser.
- Export paths: the self-contained static bundle shipped (`npm run export`); single-file HTML, then image/PDF/video capture, remain later options if the live artifact earns them.
- URL-addressable canvas and stage locations so a user and Codex can reopen the same presentation, scene, frame, layout, view mode, position, and scale context.
- Search-driven cross-deck workflows that can clone or reference slides into new compositions without erasing their source-deck identity.
