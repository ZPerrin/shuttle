---
kind: spec
status: hardened
updated: 2026-07-08
---
# Drag-reorder and the live route thread design

## Goal

Pivot the route surface per operator direction: the presenter rail, while
functional, clutters the UI — ordering should be **direct manipulation on the
map**. Dragging a scene card on the zoomed-out view and dropping it between two
others reorders the deck and re-seats every card; the route ribbon stays, not
as another readout but as live connective tissue whose links grow and cut as
cards shuffle.

This supersedes the presenter-rail half of
`2026-07-08-route-ribbon-presenter-rail-design.md`. The ribbon, the pure route
operations, the palette commands, and the `[` / `]` keys carry forward.

## What is removed

- `PresenterRail` (component, tests, CSS, App wiring) — deleted outright.
- The `workbench-dock` wrapper existed only to seat the rail above the chrome;
  the chrome returns to its original bottom-anchored placement and the dock
  contract test goes with it.
- Canvas-language entries for the rail; `Reorder Route` is re-defined around
  dragging.

## The slot model

Order and geometry are two views of one thing, reconciled by **slots**:

- A deck's routed scenes occupy N slots. Slot *i* is the canvas position of
  the scene currently at route index *i*. The slot set is the deck's authored
  constellation — **slot geometry never changes; reordering permutes which
  scene occupies which slot.**
- Any reorder — drag-drop, `[` / `]`, palette — commits through one path:
  reorder the route, re-seat each routed scene onto the slot matching its new
  index, recompute camera targets and frames (the existing restack helpers),
  keep the active frame's identity and re-derive its index. The camera never
  moves on a reorder.
- Unrouted scenes (e.g. freshly created ones) own no slot. Dragging one is a
  plain reposition: it lands where dropped and its camera target follows.
- Scenes re-seat visually via the existing `.scene-node` transform transition
  (`--shuttle-motion-smooth`) — reordering is animated for free, with no new
  motion vocabulary.

## Dragging

### Gesture arbitration

- Pointer-down **on a scene card** when the scale band is `world` or `map` and
  the layout is not `stack` becomes a card gesture: under the existing 4px
  threshold it stays a click (click-fit unchanged); past it, the card lifts
  and follows the pointer. The pan gesture is not started for that pointer.
- Pointer-down on empty canvas pans, as today. At `focus`/`detail` bands and
  in `stack` layout, pointer-down on a card behaves exactly as today (pan /
  click-fit) — zoomed in, the card's *interior* is the subject; card-level
  manipulation belongs to the zoomed-out map, per the operator's framing.
- After a completed drag, the synthetic click that follows pointer-up is
  swallowed so the drop doesn't also trigger click-fit.
- Pointer capture APIs are feature-guarded (jsdom lacks them).

### During a drag (routed scene)

- The dragged card gets a `scene-node-dragging` class: `transition: none` (it
  must track the pointer without easing), lifted elevation, above siblings.
- **Preview order** = routed scenes sorted by display center x (y as
  tiebreak), where the dragged card uses its live position and every other
  scene its slot. Current decks' slot constellations are x-monotonic, so
  x-order equals route order; the heuristic is documented as axis-projected
  and revisited if decks stop being row-ish.
- Non-dragged cards re-seat **live** onto their preview slots — they glide
  aside as the dragged card crosses gap midpoints (the CSS transition supplies
  the motion).
- The ribbon re-threads **live**: waypoints follow the preview order, and the
  dragged scene's waypoint tracks its card, so its links stretch, cut from old
  neighbors, and grow to new ones mid-drag. Marker numbers show the preview
  indices.
- The preview is transient render state inside `CanvasPlane`; App state does
  not churn per pointer-move. On drop the final order commits through the one
  reorder path above; on pointer-cancel everything snaps back to committed
  state.

### During a drag (unrouted scene)

The card follows the pointer; no preview reorder, no ribbon change. Drop
repositions the scene and recomputes its camera target and frame.

## The ribbon thread

`RouteRibbon` gains a commit tween so the path glides with the cards instead
of snapping while they animate:

- When the waypoint set changes with the **same frame ids**, marker positions
  interpolate per frame id from old to new over the card-glide duration and
  curve (680ms, `cubic-bezier(0.2, 0, 0, 1)`), recomputing the path `d` each
  frame — each marker travels with its card and the thread stays continuous.
- When the id set changes (append/remove), links cut or grow instantly — the
  literal grow/cut beat.
- No tween during an active drag (the thread is already live) and none under
  `prefers-reduced-motion` (single step), matching the flight code's contract.
- Implemented with requestAnimationFrame inside `RouteRibbon`; unit-tested
  with the repo's fake-rAF clock pattern.

## Module boundaries

- `src/workbench/canvasModel.ts` (pure, beside the existing route ops):
  - `routeSlotsForScenes({ scenes, routeSceneIds })` → ordered slots
    `{ sceneId, x, y }[]`.
  - `previewDeckOrder({ slots, draggedSceneId, dragPosition })` → scene-id
    order per the x-sort rule.
  - `reseatScenesForOrder({ scenes, slots, orderedSceneIds })` → scenes with
    routed members moved onto their order's slots, others untouched, same
    array order.
- `src/canvas/useSceneDrag.ts` — pointer bookkeeping only: candidacy,
  threshold, screen→canvas conversion, live position, drop/cancel callbacks,
  click suppression. No knowledge of routes.
- `CanvasPlane` — owns the transient preview (display scenes, preview order,
  preview waypoints) and now derives ribbon waypoints itself; App passes
  `frames` and `routeFrameIds` instead of precomputed waypoints.
- `App` — owns commits: `applyDeckOrder(orderedSceneIds)` (the one reorder
  path, also used by `[` / `]` and the palette) and
  `repositionScene(sceneId, position)`.

## Error handling and edge cases

- Dragging the only routed scene: a routed scene always commits through
  re-seat, so with one slot the drop returns it home — predictable geometry
  beats a surprise route mutation.
- Multi-pointer: only the first active pointer drags; others are ignored.
- A drag that ends outside the window (pointercancel/lost capture) restores
  committed state.
- Route/scene mismatches (route ids without frames or scenes) are skipped, as
  established.
- Reduced motion: cards snap (global CSS rule already collapses transitions),
  ribbon steps once.

## Testing

TDD; gate `npx tsc -b && npx vitest run`:

- `canvasModel.test.ts` — slots ordering; preview order for drops left of
  first / between stops / right of last; unrouted dragged scene; re-seat
  permutes routed positions onto slots and leaves unrouted scenes and array
  order intact.
- `RouteRibbon.test.tsx` — fake-rAF tween: id-matched interpolation midway,
  completion, instant on id-set change, instant under reduced motion.
- `App.test.tsx` — at map band (URL-addressed scale): drag a card between two
  others → route counter/marker numbering reflect the new order, scene
  transforms permute, camera transform unchanged, no click-fit after the drop;
  pan from empty canvas still works; drag at focus band pans instead of
  reordering; stack layout does not drag; unrouted scene drag repositions
  without touching the route; `]` now also permutes card positions. Rail tests
  are replaced by these.
- `globalCss.test.ts` — `scene-node-dragging` disables the transform
  transition and lifts the card; rail/dock contracts removed.

## Taste guardrails

Per the operator: animation taste is theirs to drive later. This slice adds no
new motion vocabulary — every animated beat reuses the existing tokens
(`--shuttle-motion-smooth` for glides, the flight easing for the thread tween,
existing elevation for lift). Anything fancier (path draw-on, per-link
stagger, drop bounce) is explicitly left for a taste pass.
