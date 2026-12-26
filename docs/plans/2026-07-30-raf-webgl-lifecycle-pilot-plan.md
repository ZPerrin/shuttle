---
kind: plan
status: living
updated: 2026-07-30
---
# 0.2.0-P1c - rAF/WebGL Lifecycle Pilot

## Decision

Migrate only `spectra-plasma` in P1c.

`PlasmaSlide` is the smallest existing production surface that exercises both
target resource classes in one component: a requestAnimationFrame loop and a
WebGL context, plus the adjacent ResizeObserver, visibility, reduced-motion,
StrictMode, and canvas-2D fallback paths that determine whether cleanup is
actually complete.

This plan is a review artifact, not an implementation kickoff. It must be
integrated and explicitly approved before execution. P1c authorizes neither
media work nor migration of any other effectful slide.

## Repository Evidence and Pilot Selection

### Evidence

| Candidate | Current resource surface | Why it is or is not the pilot |
| --- | --- | --- |
| `decks/spectra/slides/PlasmaSlide.tsx` | One mount-scoped effect mints a canvas, creates a WebGL1 program and buffer or a 2D fallback, drives rAF, observes size, listens for document visibility, renders a reduced-motion still, explicitly requests `WEBGL_lose_context`, and removes the canvas on cleanup. | Selected. One slide covers rAF and WebGL without importing interaction or domain state. Its existing mint-and-dispose design already handles StrictMode and makes lifecycle ownership observable. |
| `decks/spectra/slides/BounceSlide.tsx` | Pure DOM rAF animation, ResizeObserver, compositor mutations, wall-hit color state, and a short flash timeout. | Deferred. It adds motion-state and timeout cleanup but no WebGL evidence. |
| `decks/spectra/slides/LifeSlide.tsx` | Stateful 2D simulation, rAF stepping and painting, ResizeObserver, pointer painting, visibility handling, generation/reseed state, and a secondary paint frame. | Deferred. Its simulation continuity and interaction state are separate questions from context ownership. |
| `decks/clockwork/slides/motionHooks.ts` | One shared `useIntegratedValue` rAF hook drives all five Clockwork plates and their interactive math state. | Deferred. Changing the hook would migrate five slides at once and make a supposedly small pilot answer shared-hook rollout and five continuity cases. |
| `decks/the-lab/slides/AttentionLayer.tsx` | WebGL and rAF plus idle detection, a low-power interval, prop-driven wake/pause refs, resize and visibility effects, live uniforms, pointer-derived samples, and a two-pane test-bench host. | Deferred. It is the stress case after the basic lifecycle rule is proven, not the first proof. |

The current component census finds no other deck-owned WebGL surface.
Clockwork is rAF-only; The Lab's WebGL layer is substantially more coupled than
Plasma; Websites is unrelated to this resource pilot.

### Inference

A one-slide pilot is sufficient because Plasma exercises both requested
resource categories and both renderer outcomes. Adding a pure-rAF slide would
increase state-policy breadth without proving a second lifecycle primitive.
Adding The Lab would conflate lifecycle ownership with its low-power scheduler
and interactive test-bench model.

If Plasma cannot migrate using the existing P1a signal and component-local
state, stop. Do not solve that failure by adding generalized infrastructure.

## Scope

P1c will:

1. Read `useSlideLifecycle()` in `PlasmaSlide`.
2. Make the active Plasma instance the sole owner of its minted canvas,
   WebGL/2D context, shader program and buffer, rAF loop, ResizeObserver, and
   visibility listener.
3. Tear down that complete resource set when the instance becomes inactive,
   just as the current unmount path does.
4. Recreate a virgin canvas and renderer backend on reactivation.
5. Retain a component-local Plasma animation phase across a lifecycle
   inactive interval so the covered canvas copy pauses instead of resetting or
   jumping ahead.
6. Preserve the current reduced-motion still, document-visibility behavior,
   WebGL fallback, palette, shader, sizing, DPR cap, and visual composition.
7. Add focused automated tests and real addressed-browser evidence for owner
   transfer, cleanup, recreation, fallback, reduced motion, and StrictMode.

### Expected implementation surface

- `decks/spectra/slides/PlasmaSlide.tsx`
- new `decks/spectra/slides/PlasmaSlide.test.tsx`

No host integration change is expected. Existing P1a and P1b tests remain the
authority for scene ownership and focus. If implementation needs any other
production file, stop and revise this plan before proceeding.

## Non-goals

P1c does not:

- migrate Bounce, Life, Clockwork, The Lab, Freight, Websites, or any other
  slide;
- add a reusable animation hook, scheduler, resource registry, WebGL pool,
  context broker, generic store, or lifecycle-context field;
- change `CanvasScene`, `PresentationScene`, `DomSlideRenderer`,
  `slideLifecycle.tsx`, deck registration, or renderer architecture;
- add offscreen or viewport culling, overscan, intersection observation,
  layout-mode policy, or a one-live-instance proxy;
- share animation phase between canvas and presentation instances;
- retain a WebGL context while inactive;
- change shader code, palette, fallback fidelity, DPR, sizing math, visual
  styling, captions, or slide order;
- redesign `document.hidden` behavior or add a global tab-visibility policy;
- add context-loss recovery beyond the existing fresh-canvas fallback on the
  next lifecycle activation;
- plan or implement video, audio, decoding, autoplay, seeking, or media
  visibility behavior.

## Behavioral Contract

### Resource and state ownership

| Item | Category and owner | Lifecycle behavior |
| --- | --- | --- |
| Plasma animation phase | Scene-local state in the mounted `PlasmaSlide` instance | Retained across active → inactive → active for that instance; never copied to the other scene. |
| Minted canvas element | Disposable active-owner resource | Created only on activation and removed on deactivation or unmount. |
| WebGL context, shaders, program, buffer, uniforms | Disposable active-owner resources | Fresh per activation; explicit context loss is requested when supported before canvas removal. |
| Canvas-2D fallback context | Disposable active-owner resource | Fresh per activation when WebGL/program creation fails; canvas removed on cleanup. |
| rAF id and running flag | Disposable active-owner state | No pending or self-rescheduling callback while inactive. |
| ResizeObserver | Disposable active-owner effect | Observes only the active host and disconnects before inactive. |
| `visibilitychange` listener | Disposable active-owner effect | Installed only for active, non-reduced motion and removed on cleanup. |
| Reduced-motion preference | Existing external preference | Active reduced-motion renders the canonical still and owns no rAF or visibility listener. |
| Renderer choice (`webgl` or `canvas2d`) | Per-activation capability result | Re-evaluated on each activation; not persisted or shared. |

There is no shared Plasma domain state. Each scene copy has its own animation
phase. While presentation is active, the canvas copy freezes its retained
phase and owns no rendering resources. The presentation copy starts at the
canonical initial phase. On exit, that presentation copy is disposed and the
retained canvas copy resumes its own phase.

### Active setup

When `lifecycle.isActive` becomes true:

1. Mint a new canvas and prepend it to the existing Plasma host.
2. Attempt WebGL1 creation and program setup on that virgin canvas.
3. If WebGL or compilation fails, request loss of any partial GL context,
   remove that canvas, mint another virgin canvas, and attempt the existing 2D
   fallback.
4. Size the backing store in layout space and draw one frame immediately.
5. Attach one ResizeObserver.
6. For non-reduced motion, attach one visibility listener and start one rAF
   loop only when the document is visible.

The unmanaged lifecycle default remains active, so isolated direct renders and
exported presentation behavior remain compatible.

### Inactive cleanup

When `lifecycle.isActive` becomes false, and again safely on unmount:

1. Mark the effect disposed so a stale callback cannot draw or reschedule.
2. Snapshot the current scene-local animation phase.
3. Cancel the pending rAF and clear its running state.
4. Disconnect the ResizeObserver.
5. Remove the visibility listener if installed.
6. Request `WEBGL_lose_context` when a live GL context and extension exist.
7. Remove the minted canvas.

Cleanup is complete and idempotent. An inactive Plasma host retains only its
React-authored shell, grain, vignette, and caption. It has no `.sp-canvas`, no
live observer or listener, and no scheduled rendering callback.

Shader/program/buffer objects do not need a new object-by-object deletion
policy in this pilot; losing the context remains the existing release
mechanism. Where `WEBGL_lose_context` is unavailable, canvas removal is still
required and the browser owns final context reclamation.

### Phase and resume semantics

The retained phase is the non-reduced animation offset beyond `STILL_TIME`.

- Initial phase is zero.
- It advances while the lifecycle owner is active.
- At lifecycle deactivation, the current offset is stored in a ref.
- Time spent lifecycle-inactive is excluded.
- Reactivation draws from the retained offset, then continues advancing.
- Reduced motion always draws exactly `STILL_TIME`; toggling reduced motion off
  resumes the retained non-reduced offset.
- Phase is not synchronized between canvas and presentation.

The current document-visibility policy remains separate and unchanged: while
an active instance is hidden, its rAF stops but its canvas, context, observer,
and listener remain; when visible it restarts. P1c does not generalize
visibility into lifecycle inactivity or change the existing wall-clock
interpretation of that hidden interval.

### StrictMode and failure semantics

- Development StrictMode may create and dispose a trial resource set.
- After the settled active commit, exactly one Plasma canvas and renderer
  resource set remains for that instance.
- Every superseded WebGL context requests loss and every superseded canvas is
  disconnected.
- A settled inactive instance owns no resource set, including after StrictMode
  replay.
- WebGL absence or shader/program failure selects the existing 2D fallback; it
  is not an error and follows the same lifecycle.
- If both renderers are unavailable, the shell remains nonblank because its
  authored overlays and caption still render; cleanup still runs.

## Implementation Plan

### Phase 1 - Add a controlled resource harness

Create `PlasmaSlide.test.tsx` with:

- an explicit `SlideLifecycleProvider` wrapper;
- a deterministic requestAnimationFrame clock that can enumerate, advance, and
  invoke stale callbacks;
- an instrumented ResizeObserver;
- instrumented document visibility listeners;
- a minimal fake WebGL1 context that records program setup, draws, uniform
  time, context loss, and canvas identity;
- a minimal 2D context for fallback assertions;
- controlled `performance.now()` and reduced-motion preference.

First characterize the current active WebGL, 2D fallback, reduced-motion, and
visibility behavior. Then add owner-transfer expectations that fail because
the current component ignores lifecycle.

Checkpoint: tests distinguish live contexts, pending frames, observers,
listeners, canvases, and retained phase without relying on screenshots.

### Phase 2 - Apply the P1a seam locally

In `PlasmaSlide.tsx`:

1. Read lifecycle state at the component boundary.
2. Add one component-local phase ref; do not add React per-frame state.
3. Make the existing rendering effect return before setup when inactive and
   depend on lifecycle activity in addition to reduced motion.
4. Preserve the current virgin-canvas WebGL/fallback setup.
5. Extend the current cleanup with phase capture and a stale-callback guard.
6. Preserve the current visibility and reduced-motion branches.

Do not extract a generic hook during the pilot.

Checkpoint: active → inactive → active recreates the backend and resumes the
same instance's phase with no live-resource overlap.

### Phase 3 - Automated proof

The focused test file must prove:

- active WebGL owns one canvas, one context, one observer, at most one pending
  rAF, and the existing visibility listener;
- deactivation cancels the frame, disconnects the observer, removes the
  listener and canvas, requests context loss, and prevents a captured stale
  callback from drawing or rescheduling;
- reactivation mints a different canvas and context, immediately sizes/draws,
  and resumes the retained phase without counting inactive time;
- canvas and presentation fixtures keep independent phase;
- the 2D fallback follows the same teardown/recreate rule;
- reduced motion draws the canonical still with no rAF or visibility listener
  and still disposes its context and observer while inactive;
- visibility hide/show retains the active context and follows the shipped
  stop/restart behavior;
- StrictMode leaves one settled active resource set and no trial leaks, then
  disposes the final set on unmount;
- an unmanaged direct render remains active.

Run the focused test during iteration, then from `webapp/` run:

```sh
npm run gate
```

Checkpoint: the focused tests and full gate pass with only the planned
production component changed.

### Phase 4 - Addressed browser evidence

Use a fresh development server confirmed to serve the implementation checkout.
Start on the presentation surface:

1. Open `?view=presentation&slide=spectra-plasma`.
2. Confirm `window.__shuttle.census()` reports presentation ownership and the
   presentation Plasma has exactly one minted canvas.
3. Confirm its renderer is `webgl` when available and its current context
   reports `isContextLost() === false`; otherwise record and validate the 2D
   fallback.
4. Retain references to that canvas and context in one browser automation
   scenario, exit presentation, and confirm the old canvas disconnects and the
   old context reports lost when the extension is available.
5. Confirm the reactivated canvas copy owns a different, connected canvas with
   a non-lost context and valid native-size backing store.
6. Present the canvas card again and prove the reverse transfer: the canvas
   resource set disposes before the new presentation resource set is live.
7. Repeat one enter/exit cycle to expose context accumulation or duplicate
   canvas defects.

Use DOM and WebGL state, not elapsed animation across tool calls: the hidden
Browser pane freezes rAF. A single visual check in presentation should confirm
that the active composition, grain, vignette, caption, and fallback have not
changed, but screenshots are not lifecycle evidence.

Checkpoint: each settled state has exactly one live Plasma renderer for the
logical slide, old contexts are retired, and the visual result is unchanged.

## Acceptance Criteria

P1c is done only when:

- `PlasmaSlide` consumes the existing `useSlideLifecycle()` contract with no
  change to P1a hosts, context, or renderer;
- only lifecycle-active Plasma instances mint a canvas, own WebGL/2D resources,
  observe size, listen for visibility, or schedule rAF;
- inactive cleanup cancels and blocks rAF, disconnects observer/listener,
  requests context loss when supported, and removes the canvas;
- reactivation uses a new canvas/context and restores the same instance's
  retained phase without counting lifecycle-inactive time;
- canvas and presentation phases remain intentionally independent;
- reduced-motion, document-visibility, WebGL failure, 2D fallback, DPR, sizing,
  shader, palette, and immediate first-frame behavior remain intact;
- StrictMode has no leaked trial context, canvas, observer, listener, or frame;
- focused tests cover WebGL, fallback, reduced motion, visibility, stale
  callbacks, phase continuity, owner transfer, StrictMode, and unmanaged
  rendering;
- `npm run gate` and the addressed presentation-first browser checks pass;
- the production diff is limited to `PlasmaSlide.tsx`, with only its colocated
  test added;
- no Websites, media, other deck, lifecycle primitive, host, renderer,
  culling, store, or generalized resource-infrastructure change is present.

## Risks and Deferred Decisions

- **Context recreation can expose browser limits.** A virgin canvas and
  explicit loss minimize accumulation, but repeated owner transfers must be
  checked in a real browser.
- **The loss extension is optional.** P1c can request deterministic loss but
  cannot redefine browser reclamation where the extension is absent.
- **Phase has two pause vocabularies.** Lifecycle inactivity excludes covered
  time; existing document visibility still uses its shipped wall-clock
  behavior. A global clock policy is deliberately deferred.
- **The 2D fallback is computationally expensive.** P1c stops it while inactive
  but does not optimize its active frame cost.
- **All foreground canvas slides remain active under P1a.** P1c does not stop
  offscreen Plasma work while canvas is foreground; that belongs to later
  culling policy.
- **Other effectful slides have richer state.** Plasma success does not decide
  Bounce position, Life generations, Clockwork integrated values, or The Lab's
  low-power scheduler and interaction continuity.
- **Browser automation backgrounds tabs.** Unit tests own timing evidence;
  browser checks own live-context, DOM, and composition evidence.

## Stop/Go Gate Before Media Planning

Proceed to a separate video/audio lifecycle planning artifact only if:

- Plasma migrated with `isActive` alone and no P1a, host, renderer, store, or
  infrastructure expansion;
- active/inactive/active resource counts and cleanup order are deterministic
  under controlled rAF and StrictMode;
- a real browser can repeatedly retire and recreate the context without
  accumulation, blank output, or fallback regression;
- retained scene-local phase and independent cross-scene phase behave as
  specified;
- reduced motion and visibility remain correct;
- the full gate is green.

Stop and return to lifecycle design if inactive callbacks can reschedule, GL
contexts remain live across owner transfer, StrictMode leaks resources,
recreation blanks or exhausts the renderer, phase continuity requires shared
state, or implementation needs a generalized resource layer.

A green gate authorizes planning—not implementation—of a separately bounded
media pilot. That plan must independently decide playback state, autoplay,
decode, seek, visibility, and audio ownership. Remaining rAF/WebGL slides also
require later, separate rollout decisions; P1c does not silently migrate them.
