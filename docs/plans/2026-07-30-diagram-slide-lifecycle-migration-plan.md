---
kind: plan
status: living
updated: 2026-07-30
---
# 0.2.0-P1b - Diagram Slide Lifecycle Migration

## Decision

Migrate `DiagramSlide` as the first production consumer of the P1a lifecycle
contract. Keep Shuttle's current dual-instance renderer and the diagram's
narrow committed-SVG bridge. The canvas and presentation copies may retain
different preview state, but only the lifecycle-active copy may own
DiagramSlide's listeners, observer, gestures, hover, or drag state.

This is a review artifact, not an implementation kickoff. Execution requires
the artifact to be integrated and explicitly approved under the repository's
planning policy.

## Problem

P1a now gives every rendered slide a `SlideLifecycleState`, makes all mounted
canvas slides inactive while presentation covers the canvas, and makes the
current presentation copy active. `DiagramSlide` does not yet consume that
contract.

Today, each mounted diagram copy:

- installs a capture-phase global authoring-shortcut listener;
- installs a native wheel listener and WebKit pinch listeners;
- creates a `ResizeObserver`;
- can claim pointer gestures, retain pointer capture, and mutate pan and hover
  state;
- decides whether it owns authoring shortcuts by querying presentation and
  canvas DOM structure.

Canvas and presentation may therefore retain duplicate DiagramSlide effects
even though P1a identifies one active scene. The committed-SVG bridge already
solves a narrower problem: a successful authoring save publishes one SVG to
both copies. It deliberately leaves preview camera, diagram theme, editor mode,
and other local controls component-local.

P1b makes DiagramSlide obey the lifecycle seam without broadening that bridge
or rewriting the renderer.

## Scope

P1b will:

1. Read `useSlideLifecycle()` inside `DiagramSlide`.
2. Register DiagramSlide-owned global shortcuts, wheel/pinch listeners, and
   `ResizeObserver` only while the instance is active.
3. Make React pointer, click, wheel, drill-down, mode, theme, reset, and zoom
   entry points no-ops when inactive.
4. Dispose transient gesture state when an active instance becomes inactive:
   release pointer capture when possible, clear the drag record and click
   suppression, remove panning and hotspot-hover classes, and clear the
   hovered-group ref.
5. Replace presentation-presence DOM arbitration with lifecycle scene
   ownership while preserving the narrower canvas rule that only the current
   card, or a sole standalone diagram, receives authoring shortcuts.
6. Preserve the existing committed-SVG publication path and explicitly
   characterize state retention across active-owner transfers.
7. Prove the behavior in unit, integration, StrictMode, and addressed-browser
   checks against the real Drawn Overview diagram.

### Expected implementation surface

- `webapp/src/slides/DiagramSlide.tsx`
- `webapp/src/slides/DiagramSlide.test.tsx`
- optionally one focused host integration case in `webapp/src/App.test.tsx`
  if the existing test harness cannot prove a real DiagramSlide owner transfer

No change is expected in `DrawingSurface.tsx`,
`committedDiagramSvg.tsx`, the lifecycle primitive, either scene host, or a
deck. If implementation requires one of those changes, stop and revise this
plan before proceeding.

## Non-goals

P1b does not:

- choose between dual instances and a single live instance with a proxy;
- introduce a generic store, lifecycle registry, renderer rewrite, culling
  policy, or new lifecycle-context field;
- share or reconcile preview camera, fit, local theme, editor mode, hover, or
  drag state between scene copies;
- change the committed-SVG bridge, drawing sidecars, persistence API, or
  authoring save semantics;
- autosave, cancel, transfer, discard, or remount an open Excalidraw editing
  session on a scene transition;
- pause or instrument resources owned internally by Excalidraw;
- change diagram coordinates, fit math, zoom limits, gesture math, drill-down
  resolution, visual styling, or keyboard assignments;
- migrate another slide, add rAF/WebGL/media policy, or begin viewport
  culling;
- claim Safari verification from Chromium-only evidence.

## Behavioral Contract

### State ownership

| State | Owner | Transition behavior |
| --- | --- | --- |
| Last committed SVG per deck | Shared session/domain provider above both scenes | A successful save publishes to both mounted copies, including an inactive one. |
| `view`, derived `fit`, local diagram theme, and local SVG fallback | Each DiagramSlide scene instance | Retained while that instance remains mounted; never copied during owner transfer. |
| Authoring mode and unsaved DrawingSurface state | The scene-local DiagramSlide/DrawingSurface instance | Retained if the instance is merely covered; never implicitly saved, moved, or discarded. |
| Drag record, pointer capture, click suppression, hover identity/classes | Disposable active-owner state | Cleared on deactivation and unmount. |
| Global key listener, native wheel/pinch listeners, ResizeObserver | Disposable active-owner effects | Present only while active; cleanup is complete and idempotent. |
| Drawing save request already in flight | Existing persistence path | Allowed to finish and publish; deactivation does not turn a durability operation into cancellation. |

The narrow committed-SVG provider remains the only cross-scene diagram store.
Receiving a new committed SVG while inactive is allowed and must not reactivate
effects or overwrite scene-local view or theme state.

### Active-owner and shortcut rules

- `lifecycle.isActive` is the first gate for every DiagramSlide-owned effect
  and interaction.
- An active presentation DiagramSlide owns its authoring shortcuts.
- An active canvas DiagramSlide owns authoring shortcuts only when its slide
  article is the current active card. The existing sole-diagram fallback
  remains for unmanaged demos and isolated tests.
- The lifecycle scene replaces the broad query for whether a presentation
  diagram exists. Do not infer scene ownership by searching for
  `.presentation-scene`.
- Multiple mounted canvas diagrams remain possible. P1a intentionally marks
  every mounted canvas slide active when canvas is foreground, so lifecycle
  alone does not select a single canvas shortcut target.
- The unmanaged lifecycle default remains active and presentation-like for
  direct component renders; existing standalone tests must keep working.

### Active behavior

An active DiagramSlide preserves the shipped contract:

- wheel and WebKit pinch gestures zoom or pan the diagram and claim the host
  gesture where they do today;
- pointer drag pans, pointer hover resolves bound groups, and bound-group click
  requests drill-down;
- a background click may bubble to the host's present action;
- view controls, theme controls, and authoring shortcuts work as before;
- entering Author captures the current preview anchor, and Save/Preview use the
  existing publication path.

### Inactive behavior and cleanup

An inactive DiagramSlide may render and retain local state but must:

- have no DiagramSlide-owned global key, native wheel/pinch, or observer
  registration;
- not prevent default, stop propagation, mutate the camera or theme, enter
  authoring, start drill-down, update hover, or begin/continue a pointer drag;
- release any held pointer capture when supported;
- clear its drag record, click-suppression flag, panning class, hovered-group
  ref, and SVG hotspot-hover class;
- avoid moving focus. P1a's scene hosts own presentation focus transfer and
  restoration.

Cleanup runs when `isActive` becomes false and again safely on unmount.
StrictMode setup/cleanup repetition is valid; duplicate live ownership and
leaks are not.

### Reactivation

On reactivation, DiagramSlide:

- reattaches each owned listener and observer exactly once for the settled
  mount;
- immediately recomputes fit before or while observing future resizes, so size
  changes that occurred while inactive do not leave stale geometry;
- resumes from that instance's retained camera, theme, authoring state, and
  latest committed SVG;
- starts with no retained drag, pointer capture, click suppression, or hover.

### Authoring boundary

Only an active copy may enter Author mode or respond to the A, B, and P
shortcuts. If an already-open DrawingSurface becomes covered through an
external host transition, P1b retains it instead of risking unsaved work. The
DiagramSlide shell becomes inactive, but P1b does not claim that Excalidraw's
internal resources are paused.

P1b adds no scene lock and no automatic write. A supported authoring workflow
should leave through Save or Preview before changing scenes. Evidence of a
normal UI path that covers an editor with unsaved work is a stop condition,
not permission to add autosave or discard behavior.

### Focus and accessibility

P1a remains authoritative:

- the covered canvas is `inert` and `aria-hidden`;
- presentation entry and exit move or restore focus at the host boundary;
- DiagramSlide never focuses itself as a lifecycle side effect;
- active drill-down and authoring controls retain their current focus behavior;
- cleanup of a pointer gesture must not steal focus from the new scene owner.

## Implementation Plan

### Phase 1 - Characterize the consumer boundary

In `DiagramSlide.test.tsx`:

1. Add a small render helper that wraps diagrams in explicit canvas and
   presentation lifecycle providers.
2. Replace the dual-mount shortcut test's presentation-DOM heuristic with
   managed lifecycle states.
3. Pin the existing state split: committed SVG is shared, while camera and
   theme are instance-local.
4. Add controllable `ResizeObserver`, event-listener, and pointer-capture
   fixtures sufficient to observe setup, cleanup, and reactivation.

Checkpoint: the new owner-transfer assertions should fail against the current
DiagramSlide for lifecycle reasons, while existing diagram behavior remains
characterized.

### Phase 2 - Gate effects and interaction

In `DiagramSlide.tsx`:

1. Read the lifecycle state once near the component boundary.
2. Refactor shortcut ownership to require active lifecycle ownership, use
   `scene` for presentation, and preserve the current-card/sole-instance canvas
   arbitration.
3. Make the keydown, wheel/pinch, and ResizeObserver effects skip setup while
   inactive and include lifecycle activity in their dependencies.
4. Factor a single idempotent disposable-interaction cleanup used on
   deactivation and unmount.
5. Guard every React and control callback that can claim a gesture or mutate
   diagram interaction/view state.
6. On activation, recompute fit and reconnect the observer without resetting
   retained scene-local state.

Checkpoint: toggling one mounted instance active → inactive → active leaves no
duplicate listeners or observer and preserves its camera/theme while clearing
gesture residue.

### Phase 3 - Prove bridge and authoring behavior

Extend `DiagramSlide.test.tsx` to prove:

- only the active scene responds to A/B/P;
- an inactive canvas copy does not respond while presentation owns the slide,
  then regains ownership after presentation exits;
- successful Save/Preview publication updates the shared committed SVG even if
  the initiating copy becomes inactive while the request is in flight;
- an inactive copy receiving committed SVG does not reset camera or theme and
  does not activate effects;
- an open mocked authoring child is retained, not auto-saved or discarded,
  when its parent lifecycle becomes inactive;
- multiple active canvas diagrams preserve single current-card shortcut
  ownership;
- StrictMode leaves one settled set of active resources and no inactive set.

Do not add assertions about Excalidraw internals. Existing
`DrawingSurface.test.tsx` remains the authority for empty Done, failed save,
successful publish-before-exit, and Save-without-exit behavior.

Checkpoint: bridge and authoring tests pass without changing either bridge or
DrawingSurface production code.

### Phase 4 - Host and browser validation

Run from `webapp/`:

```sh
npm run gate
```

Then identify a fresh dev server from this checkout and validate in the
presentation scene first, using DOM and `window.__shuttle` evidence:

1. Open
   `?view=presentation&slide=drawn-overview-diagram`; verify zoom, pan,
   hotspot drill-down, view controls, theme, A/B/P, and background ownership.
2. Exit to canvas; verify the presentation copy is gone, canvas reactivates,
   focus restores under P1a, and the retained canvas preview state is usable.
3. Present from the canvas card; verify the covered canvas is inert and that
   synthetic wheel, pointer, click, and key events against it neither mutate
   the diagram nor claim the event.
4. Resize while canvas is covered, exit presentation, and verify fit is
   refreshed without resetting retained camera or theme.
5. Exercise card-started and presentation-started drill-down/return paths and
   verify the lifecycle transfer does not change navigation or focus behavior.
6. In the dev-only author surface, verify only the active copy responds to
   shortcuts and a successful save updates the visible committed SVG.

Use element-dispatched pointer sequences for gesture evidence. Chromium can
prove native wheel behavior but not the WebKit gesture path. Request one
operator Safari pinch regression check after implementation; do not change the
Safari path blindly.

Checkpoint: code gate, managed lifecycle tests, real addressed presentation,
canvas return, drill-down, and available browser checks are green.

## Acceptance Criteria

P1b is done only when:

- `DiagramSlide` consumes `useSlideLifecycle()` and no longer searches for a
  presentation diagram to choose a scene owner;
- inactive copies own none of DiagramSlide's shortcut, wheel/pinch, or observer
  registrations and cannot claim or mutate interactions;
- deactivation clears pointer capture, drag, suppression, panning, and hover
  residue without changing focus;
- reactivation refreshes fit, reattaches one settled resource set, and retains
  that copy's camera, theme, authoring state, and latest committed SVG;
- the current-card/sole-instance rule prevents multiple active canvas diagrams
  from handling one authoring shortcut;
- successful in-flight saves may finish and publish, while no transition
  implicitly saves or discards an editing session;
- the committed-SVG bridge, DrawingSurface production code, lifecycle
  primitive, scene hosts, renderer, decks, and drawing sidecars remain
  unchanged;
- tests cover active-owner transfer, inactive events, cleanup, reactivation,
  state split, authoring retention, bridge publication, multiple canvas
  diagrams, and StrictMode;
- `npm run gate` passes and the addressed Drawn Overview checks show no
  regression in zoom, pan, pinch claim, drill-down, authoring, focus, or
  accessibility;
- the Safari pinch check is either confirmed by the operator or recorded as
  pending browser-specific evidence rather than silently assumed.

## Risks and Deferred Decisions

- **Excalidraw is a retained child, not a migrated effect owner.** Preserving an
  open editor avoids data loss but may leave internal resources alive while
  covered. Solving that requires a separate authoring lifecycle decision.
- **All foreground canvas slides are lifecycle-active.** Canvas shortcut
  arbitration still needs the existing active-card/singleton rule until a
  future culling or selection contract says otherwise.
- **Native listener cleanup is easy to regress.** Stable callback identity and
  StrictMode balance must be tested; aggregate setup counts are not the
  contract.
- **Resize while inactive can stale fit.** Reactivation must measure
  immediately, not wait for a future observer callback.
- **Safari pinch cannot be proven in the Chromium pane.** Both claiming and
  driving WebKit gestures must remain paired, followed by the operator check.
- **Local preview differences are intentional.** P1b must not turn a lifecycle
  migration into camera/theme synchronization.
- **In-flight saves cross lifecycle changes.** Completion is allowed because
  committed SVG is shared durable intent; this must not be generalized to
  arbitrary async effects.

## Stop/Go Gate for Later Pilots

Proceed to one separately planned rAF/WebGL slide pilot only if P1b demonstrates
all of the following without widening P1a:

- active/inactive resource setup and cleanup are deterministic under
  StrictMode;
- owner transfer preserves scene-local state and shared committed state in
  their declared categories;
- inactive events neither mutate state nor claim host gestures;
- no lifecycle primitive, scene-host, renderer, generic-store, or bridge change
  was needed;
- diagram authoring has no observed data-loss path and active workflows remain
  intact;
- browser evidence, including the Safari pinch follow-up, has no unresolved
  ownership regression.

Stop and return to design if implementation needs a general store or renderer
change, if scene ownership still depends on broad DOM presence queries, if an
open editor can lose unsaved work, if bridge publication becomes
scene-dependent, or if active gesture behavior regresses.

After a green gate, plan exactly one rAF/WebGL pilot with controlled animation
clock and WebGL cleanup evidence. Media remains a later, separate pilot because
playback, decode, seek, and browser visibility policy introduce different
ownership questions. Neither pilot is authorized by this plan.
