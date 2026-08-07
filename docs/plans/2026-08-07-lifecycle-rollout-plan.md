---
kind: plan
status: living
updated: 2026-08-07
---
# 0.2.0 lifecycle rollout

## Decision and scope

Roll the remaining slide lifecycle consumers out in bounded, independently
reviewable slices. The existing host contract, lifecycle API, and P1a-P1e
pilots remain unchanged. Each slice must keep scene-local state local, stop
disposable work when `isActive` becomes false, clean up on unmount and
StrictMode replay, and avoid generic renderer, store, persistence, culling, or
one-live-instance infrastructure.

The rollout order is:

1. Spectra Bounce.
2. Clockwork's shared motion hooks, including Linkage drag retirement.
3. Shared TestBench/Chrome interaction ownership, then The Lab's
   AttentionLayer/VisualAttention resources.
4. Spectra Life, only after its continuity decision is recorded below.
5. Freight's async readout, GIF, and CSS-motion tail, only after its media
   representation decisions are recorded below.
6. An interaction-only compliance sweep only if the earlier slices expose a
   real lifecycle gap in Facet or Websites.

Each implementation slice requires a focused plan/spec artifact and an
independently reviewable commit. Anchor will cherry-pick only accepted commits,
run the relevant tests and browser evidence, and checkpoint a clean branch
after every integration. No push or tag is part of this rollout.

## Slice contracts

### P1f — Spectra Bounce

Own the DOM rAF, resize observer, wall-hit flash timeout, and compositor state
only while active. Cleanup must cancel every scheduled callback and disconnect
the observer; reduced motion keeps the centered still. Prove active/inactive/
active transfer, StrictMode cleanup, timeout cancellation, and no duplicate
owners with a focused test.

### P1g — Clockwork motion and drag

Make `usePrefersReducedMotion` and `useIntegratedValue` lifecycle-aware for all
five plates. Inactive plates must not keep media-query/visibility listeners or
rAF updates. Linkage must release pointer capture and clear drag state when its
owner becomes inactive. Preserve each plate's scene-local controls and math;
do not synchronize canvas and presentation parameters.

### P1h — TestBench/Chrome and The Lab Attention

First make TestBench's frame key listener, ChromeHotkeyScope, and useChromeDrag
honor lifecycle ownership, including stale hover and in-flight drag teardown.
Then make AttentionLayer allocate GL only for an active owner, retire rAF,
low-power polling, observers, visibility listeners, and GL context on
deactivation, and gate VisualAttention's resize/tab/mutation effects and
disposable attention state. Keep the two-pane experiment and its scene-local
tuning model. Add controlled two-pane, StrictMode, and active-transfer tests;
use a fresh browser session to verify no context accumulation or blank fallback.

### P1i — Spectra Life (decision-gated)

Before implementation, record whether an inactive mounted canvas retains its
generation/grid and resumes, or is intentionally reseeded. The recommendation
is to retain scene-local simulation state while stopping rAF, paint rAF,
observer, pointer, and visibility work; this is not an operator decision until
written into the slice artifact. Do not share simulation state between scenes.

Acceptance requires deterministic transfer tests for the chosen policy,
pointer painting only for the active owner, and no hidden simulation clock.

### P1j — Freight async/GIF/CSS tail (decision-gated)

Make `useCargoWeights`/`usePackedReadout` lifecycle-aware with abort/token
protection so inactive copies do not fetch or POST transcodes. Separately
record the inactive GIF policy (remove its source/re-mount, or replace with a
static poster); do not assume browsers provide a pause API for GIFs. Pause
Freight Still Ken Burns and The Lab SlideCard infinite CSS motion through a
lifecycle-derived state while preserving reduced motion.

Acceptance requires no inactive fetch/transcode, no stale completion updates,
the chosen GIF transfer behavior, and CSS pause/resume checks. Reel and Chime
core media ownership remains complete; only their shared readout tail is in
scope.

### P1k — interaction-only sweep (conditional)

Review Facet and Websites only if P1f-P1j reveal an actual gap in host inertness
or lifecycle tests. Add the smallest active-owner guards needed for handlers;
do not hoist local control, filter, or scroll state and do not change their
visual behavior.

## Decisions that must not be guessed

- Life: pause/resume retained scene-local state versus reseed on reactivation.
  The implementation must use the recorded choice and test it.
- Freight GIF: inactive source removal/re-mount versus a static poster. Decide
  based on acceptable visual continuity and decoder cost.
- Freight readout: whether inactive copies may retain already-resolved byte
  metadata (recommended) while forbidding new network work. No shared cache or
  persistence layer may be introduced to answer this question.
- CSS motion: pause inactive infinite animations; do not alter the existing
  reduced-motion policy or invent a browser-tab visibility policy.

## Validation and integration

Maker assignments stay isolated and touch only their bounded source/tests plus
the required slice artifact. Anchor reviews the diff and tests independently,
runs focused Vitest checks, then `npm run gate` at rollout checkpoints. Browser
evidence uses addressed Presentation Scene boots, DOM/console probes, StrictMode
resource instrumentation, and fresh server sessions for GL/context changes.
Safari-only gesture evidence remains operator-browser work. A failed slice is
returned without expanding scope; no commit is integrated until its worktree
is clean and its acceptance criteria are met.
