---
kind: plan
status: living
updated: 2026-07-30
---
# 0.2.0-P1a - Explicit Slide Lifecycle Ownership

## Problem

Shuttle currently has an implicit dual-instance slide contract.

- `CanvasScene` always keeps `Canvas` mounted and conditionally overlays
  `PresentationScene`.
- `PresentationScene` renders the same logical `slide.content` as a second React
  instance.
- `DomSlideRenderer` unmounts content only for buried cards in collapsed
  stacks. Stack leads, dragged cards, and every slide in free or unstacked
  layouts remain mounted; there is no viewport or offscreen culling.
- While presentation covers the canvas, the canvas subtree is neither `inert`
  nor `aria-hidden`, and focus is not deliberately transferred or restored.
- No general lifecycle signal tells a slide which scene instance may own
  animation frames, WebGL, media, observers, timers, focus, or other disposable
  resources.
- `CommittedDiagramSvgProvider` synchronizes only the last committed diagram
  SVG. It deliberately does not establish general state or effect ownership.
- Existing tests pin collapsed-stack mount culling and one diagram SVG
  continuity case, but not scene ownership, cleanup order, focus,
  accessibility, or StrictMode resource safety.

The shipped corpus already exercises this ambiguity: Spectra and Clockwork own
animation loops and observers; Spectra and The Lab own WebGL; Freight owns
video, audio, and decode work; Diagram Slide owns observer and interaction
state.

P1a makes lifecycle ownership explicit and executable without changing the
dual-instance architecture, adding viewport culling, or migrating production
slides.

## Scope

P1a implements the lifecycle seam and proves it through Shuttle's real hosts.
The work stays under `webapp/src/`; it does not modify decks or deck
registration.

### Lifecycle primitive

Add a small primitive under `webapp/src/slides/`:

```ts
type SlideScene = "canvas" | "presentation";

type SlideLifecycleState = {
  slideId: string;
  scene: SlideScene;
  isActive: boolean;
  reason:
    | "canvas-foreground"
    | "canvas-covered"
    | "presentation-foreground"
    | "unmanaged";
};
```

Expose `useSlideLifecycle()` for slide content and a host-facing provider or
wrapper used only where `slide.content` renders.

The unmanaged default is presentation, active, and `unmanaged`. This
permissive fallback keeps isolated component tests and third-party direct
renders working. Host-coverage tests must prove that Shuttle's actual canvas
and presentation paths never rely on it.

### Host wiring

- Canvas-rendered content receives `scene: "canvas"`.
- Presentation-rendered content, including standalone `PresentationApp`,
  receives `scene: "presentation"`.
- Every canvas provider switches from active to inactive whenever a
  presentation overlay exists.
- The current presentation provider is active.
- Presentation content is keyed by `slide.id`, so route and drill-down
  navigation clean up the outgoing logical slide before the incoming slide
  becomes owner.

### Accessibility and focus

- While presentation is open, the canvas root is both `inert` and
  `aria-hidden="true"`.
- Pointer, wheel, and keyboard gesture entry points on an inactive canvas do no
  work, including when invoked synthetically.
- The presentation root is programmatically focusable.
- Entering presentation records the prior focus target. If focus is in the
  newly inactive canvas or nowhere useful, focus moves to presentation.
- Presentation navigation preserves focus on persistent presentation controls.
  If focus belonged to outgoing slide content and becomes disconnected or
  falls to the document body, it moves to the new presentation root.
- Leaving presentation restores the exact prior element when it is still
  connected. Otherwise it focuses the originating slide article, then the
  canvas shell as the final fallback.
- Slide articles and the canvas shell may use `tabIndex={-1}` for programmatic
  fallback without joining the ordinary tab order.

### Characterization and proof

Add an instrumented test-only component or fixture that records:

- mount and unmount;
- active resource setup and cleanup;
- current slide and scene ownership;
- component-local state continuity.

Use it to prove the mount matrix, owner transfers, focus rules, accessibility
state, and StrictMode cleanup across normal presentation, addressed boot, and
drill-down.

## Non-goals

P1a does not:

- choose one live instance, a canvas proxy, or another final renderer
  architecture;
- add a generic session or domain state store;
- migrate Diagram Slide, Spectra, Freight, Clockwork, Facet, The Lab, or any
  other production deck;
- add viewport or offscreen culling, overscan, Intersection Observer policy,
  or zoom-aware level of detail;
- define browser-tab `document.hidden` behavior;
- add media autoplay policy, WebGL pooling, an animation scheduler, an observer
  registry, or another pause API;
- change collapsed-stack culling;
- promise component-local state continuity between canvas and presentation
  instances;
- change persistence, address, or sidecar schemas;
- redesign scene visuals or motion;
- change Excalidraw authoring behavior.

## Behavioral Contract

### State categories

Every piece of slide state belongs to one category.

#### Shared session or domain state

Logical content that must agree across scene instances during one app session
is owned above both instances and keyed by stable deck or slide identity.
Committed diagram SVG is the current narrow example. P1a creates no generic
store.

#### Scene-local view state

Camera, local controls, transient theme, and other choices intentionally
allowed to differ between the canvas card and presentation remain
component-local. A covered canvas instance may retain this state because it
stays mounted.

#### Disposable interaction state

Hover, pointer capture, drag, focus, pending timers, listeners, observers,
media playback, and animation or rendering loops are disposable. A
lifecycle-aware component releases them whenever `isActive` becomes false and
again safely on unmount.

#### Persisted state

URL state, sidecars, local storage, and committed files remain with their
existing owners. A scene transition never writes persisted state implicitly.

#### Runtime effect resources

Effect resources are disposable state with the strict active-owner invariant
defined below.

### Mount rules

P1a preserves the current mount model.

- In a collapsed source deck, only the stack lead's content mounts. A grabbed
  slide temporarily mounts as the lead. Buried article shells remain, but their
  content is absent and the shells are CSS-hidden.
- In free or unstacked layouts, every slide's content mounts, including
  offscreen slides.
- The canvas remains mounted under a presentation overlay.
- Presentation mounts exactly the current slide.
- A `slide.id` change remounts the presentation subtree.
- A standalone artifact mounts one current presentation slide.

These defaults are intentionally reversible. P1a adds a host signal and scene
attributes, not a new storage or rendering architecture.

### Active-owner rules

The invariant is per logical slide: **at most one scene instance is active at a
settled React commit**.

- With the canvas in the foreground and no presentation overlay, every mounted
  canvas slide instance is active. P1a does not distinguish onscreen from
  offscreen.
- With a presentation overlay open, every canvas slide instance is inactive
  because the whole canvas is covered. The current presentation slide instance
  is active. Other logical slides may have no active owner.
- In a standalone artifact, the current presentation slide is active.
- Buried stack content is unmounted and has no owner.
- An unmanaged direct render outside a Shuttle host uses the active fallback.
  Tests ensure real hosts are always managed.

A lifecycle-aware effect includes `isActive` in its effect dependencies and
returns complete, idempotent cleanup. During an owner transfer, cleanup for the
prior active branch completes before the next active setup. StrictMode may
intentionally set up and clean up more than once, so exact aggregate call
counts are not a product contract. No overlap and no leaked owner are.

### Transition semantics

#### Canvas to presentation

The same state update marks every canvas provider inactive and mounts the keyed
presentation provider active. Canvas components remain mounted and keep their
scene-local state. Lifecycle-aware canvas resources clean up before
presentation resources start. The canvas becomes inert and hidden from
assistive technology, and focus moves to presentation.

#### Presentation slide A to slide B

This includes route navigation, arrow keys, presentation controls, and
drill-down.

The canvas remains inactive throughout. Slide A's keyed presentation subtree
cleans up and unmounts before slide B becomes active. Persistent controls keep
focus; focus lost with outgoing slide content falls back to the presentation
root.

#### Presentation to canvas

The presentation owner cleans up and unmounts before canvas providers
reactivate. The canvas loses `inert` and `aria-hidden`. Focus returns through
the prior-element, origin-card, and canvas-shell fallback chain. Retained
canvas scene-local state does not change.

#### Addressed presentation boot

The canvas starts inactive and hidden from assistive technology. Presentation
starts active. With no prior focus target, the presentation root receives
focus.

#### Drill-down

Drill-down uses the ordinary presentation-owner transitions and no special
lifecycle channel. A card-started exit reactivates the canvas. A
presentation-started exit changes the keyed presentation owner, preserving the
current route semantics.

### Focus, accessibility, and cleanup rules

- Focus never remains inside a subtree after it becomes inactive or inert.
- Inactive canvas content is absent from the accessibility tree.
- Presentation keeps its authored-content purity. Lifecycle providers render
  no visible metadata or card shell.
- Inactive means "may remain mounted but must not own effects or interaction,"
  not "must unmount."
- When production slides migrate, cleanup cancels animation frames and timers,
  disconnects observers and listeners, releases pointer capture, pauses owned
  media, and releases WebGL or related handles.
- P1a proves cleanup with the instrumented fixture. It does not retrofit
  production slides.

## Implementation Plan

### Phase 0 - Pin the current mount matrix

Likely files:

- `webapp/src/renderers/DomSlideRenderer.test.tsx`
- a test-local lifecycle probe or a fixture under
  `webapp/src/decks/__fixtures__/`

Add or strengthen tests for:

- collapsed lead mounted and non-lead absent;
- dragged card mounted as lead;
- free and unstacked content all mounted;
- canvas still mounted behind presentation;
- presentation containing only the current slide's content.

**Checkpoint:** tests describe the current mount behavior before lifecycle
behavior changes.

### Phase 1 - Add the lifecycle primitive and host plumbing

Likely files:

- new `webapp/src/slides/slideLifecycle.tsx`
- new `webapp/src/slides/slideLifecycle.test.tsx`
- `webapp/src/slides/Slide.tsx`
- `webapp/src/renderers/DomSlideRenderer.tsx`
- `webapp/src/canvas/Canvas.tsx`
- `webapp/src/scenes/PresentationScene.tsx`
- `webapp/src/scenes/CanvasScene.tsx`

Work:

1. Add the lifecycle types, context, hook, and fallback.
2. Wrap content at the canvas and presentation render points.
3. Pass canvas scene activity through `Canvas` and `DomSlideRenderer` to
   `Slide`.
4. Key presentation lifecycle and content by slide id.
5. Add nonvisual data attributes only where they make deterministic assertions
   clearer.

Tests prove:

- the hook receives the correct slide, scene, reason, and fallback;
- every real host supplies a managed value;
- the owner registry never exceeds one owner per slide through enter,
  navigation, and exit;
- covered canvas local state survives because its instance stays mounted;
- presentation state is fresh for each logical slide id.

**Checkpoint:** lifecycle tests pass without modifying a shipped deck.

### Phase 2 - Enforce inertness and focus handoff

Likely files:

- `webapp/src/canvas/Canvas.tsx`
- `webapp/src/scenes/CanvasScene.tsx`
- `webapp/src/scenes/PresentationScene.tsx`
- `webapp/src/App.test.tsx`
- `webapp/src/scenes/PresentationScene.test.tsx`
- `webapp/src/present/PresentationApp.test.tsx`

Work:

1. Apply and remove `inert` and `aria-hidden` on the canvas.
2. Guard canvas gestures while inactive.
3. Add the entry, navigation, and exit focus handoff with the specified
   fallback order.

Tests cover:

- canvas accessibility and inert state after click, addressed boot, Escape,
  route navigation, and drill-down exit;
- focus leaving the canvas when presentation begins;
- exact prior focus restoration when possible;
- origin-card and canvas-shell fallbacks;
- presentation controls retaining focus during slide navigation;
- standalone artifact presentation remaining active and accessible.

**Checkpoint:** existing key ownership and interactive-slide tests still pass.

### Phase 3 - Prove resource ownership under StrictMode

Use the instrumented component to register `{ slideId, scene }` only while
active and unregister it during cleanup.

Cover:

- canvas to presentation to canvas;
- presentation slide A to slide B;
- card-started and presentation-started drill-down;
- addressed presentation boot;
- React `StrictMode`.

Assert:

- no logical slide ever has more than one active owner;
- no owners remain after unmount;
- cleanup precedes replacement setup;
- an inactive canvas remains mounted while owning no instrumented resources.

**Checkpoint:** the fixture is sufficient to serve as the next phase's
Diagram Slide migration harness.

### Phase 4 - Validate the slice

1. Run `npm run gate` from `webapp/`.
2. Start a fresh development server from the implementation worktree and
   verify its process working directory.
3. Validate these addressed browser scenarios:
   - collapsed lead to presentation to Escape;
   - expanded slide to presentation to Arrow Right to Escape;
   - `?view=presentation&slide=<id>` boot to Escape;
   - diagram drill-down started from a card and from presentation;
   - focus an embedded control, enter presentation, and leave it.
4. Prefer DOM evidence:
   - `window.__shuttle.census().scene`;
   - canvas `inert` and `aria-hidden`;
   - `document.activeElement`;
   - lifecycle test or probe state.
5. Verify resource ownership on the development StrictMode surface. An
   exported artifact cannot prove StrictMode double-effect cleanup.

## Acceptance Criteria

P1a is complete only when:

1. Both canvas and presentation render paths provide explicit lifecycle state.
   No Shuttle host falls through `unmanaged`.
2. The existing mount matrix is unchanged: no new viewport culling, no canvas
   unmount under presentation, and collapsed non-lead behavior is preserved.
3. At a settled commit, the instrumented logical slide never has more than one
   active owner across entry, navigation, exit, addressed boot, and both
   drill-down return modes.
4. A covered canvas remains mounted and retains scene-local test state, while
   lifecycle-aware resources remain fully cleaned up until reactivation.
5. Presentation navigation remounts by logical slide id and cleans the outgoing
   owner before starting the incoming owner.
6. While presentation is open, the canvas is `inert`, has
   `aria-hidden="true"`, and rejects synthetic gesture mutation. Those
   conditions clear on exit.
7. Focus never remains in the inactive canvas. Entry, navigation, and exit use
   the specified fallbacks without stealing focus from persistent
   presentation controls.
8. Standalone `PresentationApp` reports one active presentation owner and
   retains its existing navigation and control behavior.
9. StrictMode tests show no leaked or overlapping owners.
10. Existing tests, new tests, and the full `npm run gate` pass.
11. Browser evidence covers all Phase 4 scenarios against the implementation
    worktree's server.
12. No change lands under `decks/`.

## Risks And Deferred Decisions

### Risks inside P1a

- jsdom does not enforce browser `inert` semantics. Unit tests assert
  attributes and guarded handlers; browser validation proves real focus
  behavior.
- Keying presentation by slide id may expose components that accidentally rely
  on cross-slide reconciliation. Fresh logical-slide state is the chosen
  contract; such regressions are surfaced rather than weakening the key.
- StrictMode makes exact setup and cleanup counts brittle. Tests assert
  ownership concurrency, leaks, and transfer order instead.
- The prior focus origin may disappear after navigation, layout, or deletion.
  The fallback chain is part of the contract.
- The safe unmanaged default can hide a missing provider. Host-coverage tests
  are mandatory.
- P1a does not yet stop real Spectra, Freight, Clockwork, The Lab, or Diagram
  Slide resources because those components do not consume the hook. Its
  deliverable is the enforceable host contract, migration harness, and
  immediate inert and focus correctness.

### Deferred decisions

The following do not block P1a:

- dual instances versus one live instance or a canvas proxy;
- viewport and offscreen activity or overscan;
- which Diagram Slide fields become shared versus scene-local;
- media pause and resume versus restart semantics;
- browser-tab visibility in the lifecycle model;
- a generic shared session store.

## Stop/Go Gate

### Go to Diagram Slide

Proceed to a Diagram Slide-only migration when every acceptance criterion
passes and the lifecycle hook governs the instrumented fixture through ordinary
presentation and both drill-down return paths without slide-specific host
exceptions.

Diagram Slide goes first because it already has the narrow committed-SVG
session channel and a cross-scene continuity test. It is the safest real
consumer with which to test the state categories.

### Stop and revise P1a

Do not migrate a production slide if:

- an owner overlaps or leaks under StrictMode;
- addressed boot or drill-down needs a second lifecycle mechanism;
- focus remains in an inactive or accessibility-hidden subtree;
- basic cleanup requires a proxy or generic store;
- host wiring needs deck-specific knowledge.

### Gate broader effects and media separately

Do not proceed directly from P1a to broad effect or media migrations. After
Diagram Slide is green, inspect whether it required only
`useSlideLifecycle()` and ordinary effect cleanup.

If it did, plan separate pilots by resource class:

1. animation frame and WebGL slides;
2. video and audio slides;
3. observer-heavy and remaining stateful slides.

If Diagram Slide needs a contract change, fold that change back into P1a and
repeat its gate before touching the broader corpus.
