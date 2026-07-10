---
kind: spec
status: hardened
updated: 2026-07-08
---
# Chain graph and orphaning design

## Goal

Final iteration on the route surface, per operator direction: the route reads
as a **directed graph whose nodes are the slides themselves** — no numbered
marker berths — and the chain has physicality: dragging a slide far enough
away breaks it loose (the remainder closes ranks to stay contiguous, the
slide is orphaned) and dragging an orphan back in splices it into the chain
at an arbitrary point. The Field scene's particle language (home anchors,
proximity tension, deterministic jitter) informs the affordances: tension
before the snap, a small burst at cut/join, a ghost slot where things will
land.

Supersedes the ribbon rendering of `2026-07-08-drag-reorder-route-thread-design.md`;
the slot model, gesture arbitration, single commit path, and tween approach
carry forward.

## What is removed

- `RouteRibbon` and `routePath.ts` (numbered berthed markers, the single
  smoothed thread) — replaced by `RouteGraph` + `chainGeometry.ts`.
- Marker click-to-jump: cards are the nodes and click-fit already activates a
  card's frame, so the affordance is native now.

## The directed graph

New pure module `src/canvas/chainGeometry.ts` (named apart from `RouteGraph.tsx` — the two differ only by case otherwise, which misresolves extensionless imports on case-insensitive filesystems):

- `rectBoundaryPoint(rect, toward)` — where the segment from a rect's center
  toward a point crosses the rect's boundary.
- `chainEdges({ nodes })` — for ordered chain nodes `{ sceneId, x, y, width,
  height }`, one edge per consecutive pair, anchored boundary-to-boundary
  along the center line: `{ fromSceneId, toSceneId, x1, y1, x2, y2 }`. Edges
  whose rects overlap (no boundary gap) fall back to the center segment.
- `chainInsertionIndex({ centers, position })` — where a dropped center lands
  in the x-ordered chain (y tiebreak), matching `previewDeckOrder`'s rule.
- `distanceToNearestCenter({ centers, position })` — tether math.
- `graphBounds(rects, margin)` — sizes the overlay SVG.
- `CHAIN_TETHER_RADIUS = 1300` (canvas px) — beyond this distance from every
  other routed card's center, the dragged card is off the chain. A hair over
  the deck stride (1200) so dragging along the row can never orphan by
  accident; breaking loose takes a deliberate perpendicular pull.

New component `src/canvas/RouteGraph.tsx` (SVG overlay inside
`.canvas-plane`, under the cards, `pointer-events: none` throughout — edges
are wayfinding, not controls):

- One `<path>` per edge with a counter-scaled arrowhead at the target end
  (direction is the point), dashed like the old thread, plus a slow
  dash-drift animation for flow (the global reduced-motion rule collapses
  it).
- Edge status from the active node: edges before the active card `visited`,
  the edge leaving it `current`, the rest `upcoming` — tinted via
  `data-edge-status`, subtle.
- **Commit tween carried over, keyed by scene id:** node rect changes with
  the same id set interpolate over the cards' 680ms glide so edges travel
  with the cards; id-set changes (orphan/insert) cut/grow instantly. No
  tween mid-drag; reduced motion snaps.
- Detail-band fade and stack-mode absence carry over (same CSS hooks,
  `.route-graph`).

## Chain mechanics

Tether = distance from the dragged card's center to the nearest *other*
routed card's center. Four drop outcomes:

| Dragged card | Within tether | Beyond tether |
|---|---|---|
| Routed | **Reorder** (unchanged): slot permutation + full re-seat | **Orphan**: leave the route; the remainder re-seats onto the slot prefix (closing ranks); the card stays where dropped |
| Unrouted, framed | **Insert**: splice into the route at the x-order index; the card stays where dropped; nobody else moves — the chain bends through it | **Reposition** (unchanged) |
| Unrouted, frameless | Reposition (a scene must be framed — `F` — before it can join the chain; the route is an ordered path through *frames*) | Reposition |

- Orphaning reuses `removeFrameFromRoute` plus a prefix re-seat
  (`reseatScenesForOrder` with the shrunk order over the old slots already
  yields the close-ranks contraction). Active-frame bookkeeping follows the
  established removal semantics (hand off to the surviving stop; camera never
  moves).
- Insertion adds one pure op beside the others:
  `insertFrameInRoute(routeFrameIds, frameId, index)` (no-op when already
  routed; index clamped).
- Both commit through App alongside `applyRouteFrameOrder`:
  `orphanScene(sceneId, position)` and `insertScene(sceneId, index,
  position)`; `CanvasPlane` picks the outcome from geometry at drop time.

## Live preview during a drag

`CanvasPlane`'s transient preview gains modes, all pure functions of drag
position:

- **Reorder** (routed, within tether): as today — siblings re-seat live onto
  preview slots; plus a **ghost slot**: a faint dashed rounded-rect drawn by
  `RouteGraph` at the slot the dragged card will land on.
- **Orphaning** (routed, beyond tether): the dragged card's edges are gone,
  the remainder previews the close-ranks contraction live — pull a card out
  and watch the chain seal behind it. Crossing back inside the tether
  restores the reorder preview.
- **Tension** (routed, approaching the tether): edges touching the dragged
  card fade and their dash gaps stretch as tension rises (a pure function of
  distance/tether, passed as a 0..1 to `RouteGraph`) — the link visibly
  strains before it snaps, so the threshold is legible *before* it happens.
- **Inserting** (framed orphan, within tether): the chain previews the splice
  — the two new edges render with `data-edge-forming` (lighter, not yet
  committed); no cards move.
- **Burst**: when the chain's membership changes — a cut or a join, whether
  committed on drop or crossed live at the tether mid-drag — `RouteGraph`
  emits a one-shot particle burst at the changed card: a handful of dots
  blooming outward and fading over ~350ms, Field-style (deterministic
  per-index jitter, token colors), skipped entirely under reduced motion.
  Firing on live crossings makes the snap/rejoin moment legible while the
  finger is still down. Isolated in the component so a taste pass can
  retune or remove it in one place.
- The dragged card lifts a touch more than before (slight inner scale with
  the existing elevation token).

## Orphan legibility at rest

Scenes that are framed but not routed get a `scene-node-orphan` class: a
dashed accent outline on the card shell (CSS only), so the map always shows
which slides are off the chain. (`DomSceneRenderer` learns the routed id
set.)

## Module boundaries

- `chainGeometry.ts` — geometry + tether math, pure.
- `RouteGraph.tsx` — rendering, edge statuses, ghost slot, tension styling,
  commit tween, burst. No route knowledge beyond ordered nodes.
- `useSceneDrag` — unchanged (pointer bookkeeping only).
- `CanvasPlane` — preview modes and drop-outcome selection.
- `App` — commits: `applyRouteFrameOrder` (reorder), `orphanScene`,
  `insertScene`, `repositionScene`.
- `canvasModel.ts` — gains `insertFrameInRoute`; everything else reused.

## Error handling and edge cases

- Orphaning the active card hands the active frame to the surviving stop
  (established rule); the orphan stays inspectable by click-fit.
- Orphaning down to one routed scene: a one-node chain has no edges; the
  remaining card keeps slot 0. Orphaning the *last* routed scene empties the
  route (`0/0` readout, no graph); rejoining requires `R` on a framed active
  scene (a one-card chain has no tether anchor to drag against) — accepted.
- Inserting at the ends splices before the first / after the last card.
- Two cards at equal x insert deterministically via the y tiebreak.
- Mid-drag zoom changes the band but not the drag (tether math is in canvas
  space; the gate applies at pointer-down, as established).
- Reduced motion: no tween, no dash drift, no burst; previews and commits
  land in single steps.

## Testing

TDD; gate `npx tsc -b && npx vitest run`:

- `routeGraph.test.ts` — boundary anchoring (horizontal, diagonal, and
  overlapping rects), edge building order, insertion index (ends, between,
  tiebreak), tether distances, bounds.
- `canvasModel.test.ts` — `insertFrameInRoute` (ends, middle, clamp, dupe
  no-op by reference).
- `RouteGraph.test.tsx` — edges with `data-edge-from/to` per consecutive
  pair; arrowheads; statuses around the active node; tension attenuates the
  dragged card's edges; forming edges flagged; ghost slot rendered; tween by
  scene id (fake rAF); burst emitted on edge-set change and suppressed under
  reduced motion; nothing renders for a one-node chain.
- `App.test.tsx` — existing drag/reorder/bracket tests re-targeted from
  marker names to edge from/to assertions; new: orphan drag (route shrinks,
  remainder closes ranks onto prefix slots, orphan keeps drop position and
  gains the orphan class), rejoin drag (route splices at the x-order index,
  card keeps drop position, nobody else moves), frameless scene cannot join,
  orphan-at-rest class present after palette removal too.
- `globalCss.test.ts` — `.route-graph` pointer-events none + detail fade;
  orphan outline contract; dash-drift animation exists; dragging lift
  contract carries over.

## Taste guardrails

Every animated beat reuses existing tokens (680ms glide curve, elevation,
accent palette); the two new visual behaviors (tension fade, burst) are
pure-function-of-state and isolated for a later taste pass. The burst is the
only net-new motion idea, kept small (≤8 dots, ≤400ms, low alpha) and
deletable in one place.
