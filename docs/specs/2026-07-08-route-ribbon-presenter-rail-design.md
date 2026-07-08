---
kind: spec
status: superseded
updated: 2026-07-08
---
# Route ribbon and presenter rail design

## Goal

Make the route — the ordered path through frames that already drives arrow-key
navigation — visible and drivable. Today the route exists only as data
(`routeFrameIds` in `App.tsx`) and a `3/5` counter in the workbench chrome. The
canvas language has promised more since the start: the `Map` scale band is defined
as "one presentation as a scene constellation **with route paths** and notes."
This slice delivers the route path, plus a docked presenter control for jumping
and reordering, converting the deck's declared route from invisible structure
into the presentation's legible spine.

Direction chosen over the deferred alternatives (deck-picker UI, single-file
export, new showcase scenes) because it advances the charter's authoring bet —
"author camera routes as data first, then promote repeated route patterns into
timeline or presenter controls" — and enriches the existing demo deck without
adding content.

## Scope

In scope:

- **Route ribbon** — an SVG path drawn on the canvas through the route's frames
  in order, with numbered, clickable stop markers.
- **Presenter rail** — a docked strip of route stops: click to jump, controls to
  reorder a stop or remove it from the route.
- **Route-editing commands** — move the active stop earlier/later and remove it,
  available from the command palette and (for reorder) the `[` / `]` keys.
- Canvas-language and roadmap updates naming the new surfaces.

Out of scope (deliberately deferred):

- Persisting an edited route back to the deck folder — that is the File System
  Access write-back slice. Route edits remain session-local, exactly like
  today's `route.append.current`.
- Route stops in the URL address. The canvas address keeps its current fields.
- Drag-to-reorder on the rail. Move-earlier/move-later buttons and keys carry
  the authoring story without pointer-drag machinery; drag can be promoted
  later if the buttons prove clumsy.
- A stage-side presenter HUD (next-up peek, timer, notes). Natural follow-up
  once the rail exists; the stage keeps its current chrome-free look.

## Design

### Route ribbon

New pure-geometry module `src/canvas/routePath.ts`:

- `routeWaypoints({ frames, routeFrameIds })` — maps the route's frame ids to
  ordered waypoints `{ frameId, x, y }` using each frame's camera target
  position (the scene center). Ids with no matching frame are skipped.
- `routePathD(points)` — an SVG path `d` string: empty for fewer than 2 points,
  a straight `M…L…` for exactly 2, and a Catmull-Rom-derived cubic Bézier
  through all points for 3+, so the authored camera path reads as one smooth
  gesture rather than a wire diagram.
- `routeBounds(points, margin)` — the bounding box (plus margin) used to size
  and position the overlay SVG element.

New component `src/canvas/RouteRibbon.tsx`, rendered inside `.canvas-plane` in
`CanvasPlane` so it inherits the camera transform:

- An absolutely positioned `<svg>` sized from `routeBounds`, drawing the path
  once, uniform style (a dashed, low-contrast stroke — the route is wayfinding,
  not content).
- A numbered marker per stop. Markers are the semantic elements: each is
  focusable with an accessible name ("Route stop 2: Compounding"); clicking one
  focuses that frame via the existing `focusFrameById` flight. Marker states:
  visited (filled), current (ringed), upcoming (hollow).
- **Counter-scaling:** stroke width and marker radius divide by
  `viewport.scale` (clamped to sane bounds) so the ribbon reads like map
  ink — constant on screen at every zoom, never inflating over scenes.
- **Pointer transparency:** the `<svg>` itself takes `pointer-events: none`;
  only markers re-enable pointer events. Canvas pan/zoom gestures pass through
  everywhere else.
- **Layout modes:** the ribbon renders in `free` and `unstacked` layouts and is
  absent in `stack` (piled scenes make the path meaningless).
- **Scale bands:** full presence in `world`/`map`/`focus`; at `detail` the
  ribbon fades to a whisper via CSS keyed off a `data-band` attribute, so a
  zoomed-in scene is not overdrawn by wayfinding ink.

### Presenter rail

New component `src/app/PresenterRail.tsx`, docked bottom-center of the shell:

- One chip per route stop: stop number plus the scene title, CSS-truncated.
  The active stop carries `aria-current="step"` and a highlighted style.
- Clicking a chip jumps there through the existing
  `focusRouteFrameByIndex` (which already handles stack-mode restacking and
  eased flights).
- Each chip exposes three quiet controls, revealed on hover/focus-within:
  move earlier (‹), move later (›), remove from route (×). All are real
  buttons with accessible names.
- The rail hides with the chrome (`\`), when the route is empty, and while a
  scene is staged (the fullscreen stage covers it anyway).
- On narrow screens the rail scrolls horizontally inside its own bounds; it
  never widens the page (CSS contract-tested, per the repo's established
  pattern for layout invariants).

### Route model operations

`src/workbench/canvasModel.ts` gains two pure functions beside
`appendFrameToRoute`:

- `moveFrameInRoute(routeFrameIds, frameId, direction)` — swaps the stop one
  position earlier (`-1`) or later (`1`); returns the same array when the id is
  absent or the move would leave the bounds.
- `removeFrameFromRoute(routeFrameIds, frameId)` — removes the stop; returns
  the same array when absent.

### Commands, keys, and App wiring

- New commands in `src/app/commands.ts`: `route.move.earlier` ("Move route stop
  earlier"), `route.move.later` ("Move route stop later"), `route.remove.current`
  ("Remove stop from route") — all palette-visible.
- Keymap: `[` → `route.move.earlier`, `]` → `route.move.later` (plain keys,
  modifier-guarded like the rest of the keymap). Removal stays palette/rail-only;
  a bare key for a destructive-ish act invites accidents.
- `App.tsx` keeps route state where it lives today and adds handlers that apply
  the pure operations and maintain `activeRouteIndex`: the index keeps pointing
  at the same active frame across any move or removal of *other* stops; when
  the active stop itself moves, the index follows it; when the active stop is
  removed, the index clamps to the next surviving stop (or the previous one
  when the last stop was removed) and the active frame and scene hand off to
  that survivor, so the readout, the rail highlight, and
  `route.append.current` agree on the current frame (an emptied route leaves
  the scene as an unframed subject). Route edits never move the camera.
- `CanvasPlane` accepts the waypoint/interaction props and renders the ribbon;
  `App` derives waypoints from `frames` + `routeFrameIds` and passes
  `focusFrameById` for marker clicks.

### Language

`docs/canvas-language.md` gains two spatial terms — `Route Ribbon` (the drawn
route path on the canvas) and `Presenter Rail` (the docked strip of route
stops) — and pilot actions `Jump to Route Stop`, `Reorder Route`, and
`Remove Route Stop`.

## Error handling and edge cases

- Route ids without a matching frame are skipped in both ribbon and rail
  (defensive; today's flows can't produce them, imported decks might).
- Empty or single-stop routes: no path is drawn; a single stop still shows its
  marker and rail chip.
- `appendFrameToRoute` already dedupes, so stops stay unique; move/remove are
  no-ops on absent ids and return the input array unchanged for cheap
  memoization.
- Reordering never moves the camera; jumping uses existing flight code, so
  reduced-motion and gesture-cancel behavior are inherited, not re-implemented.

## Testing

TDD throughout, gated on `tsc -b && vitest run` in this worktree:

- `routePath.test.ts` — waypoint ordering respects the route; missing ids
  skipped; `d` string shapes for 0/1/2/3+ points; bounds include margin.
- `canvasModel.test.ts` — move/remove: happy paths, boundary clamps, absent-id
  no-ops returning the same reference.
- `RouteRibbon.test.tsx` — one numbered marker per stop; visited/current/
  upcoming states; marker click reports the frame id; stroke and radius
  counter-scale with viewport scale; nothing renders for empty routes.
- `PresenterRail.test.tsx` — chips in route order with `aria-current` on the
  active stop; select/move/remove callbacks fire; accessible names present.
- `App.test.tsx` — rail reflects the deck's declared route; clicking a stop
  updates the route counter and active frame; `]` reorders the active stop and
  the rail order changes; palette removal shrinks the route; ribbon present in
  free/unstacked, absent in stack; ribbon markers appear for frames appended
  via `route.append.current`.
- `globalCss.test.ts` — rail horizontal-scroll containment on narrow screens;
  ribbon pointer-events contract; detail-band fade rule exists.
