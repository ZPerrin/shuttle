---
kind: plan
status: living
updated: 2026-08-07
---
# 0.2.0-P2 — viewport-aware lifecycle activity

## Decision and scope

Extend the existing slide lifecycle so a canvas slide may own disposable work
only when it is both the foreground canvas owner and geometrically visible (or
within the configured overscan band). A presented slide remains eligible to
animate whenever its presentation lifecycle is active; presentation ownership
is not limited by canvas geometry. Covered canvas instances remain inactive as
today. Visibility pauses work without unmounting a slide or changing its
scene-local state.

The capability is generic, but its first behavior pilot is `spectra-life`:
retain its generation/grid while offscreen, stop its simulation and paint work,
then resume from the retained state without fast-forwarding elapsed time or
re-seeding. No state is shared between canvas and presentation instances.

## Visibility semantics

### Free and unstacked canvas layouts

Each mounted slide is visible when its layout rectangle intersects the canvas
viewport plus an overscan band. A slide outside the exit band is not visible
and must pause disposable work. Intersection is evaluated in the canvas's
layout coordinate system, then projected through the existing camera; zoom and
pan therefore change visibility without changing slide dimensions or state.

### Collapsed and stacked layouts

Geometry alone is insufficient: a buried slide can intersect the viewport while
another slide occludes it. The visibility result must combine viewport
intersection with the existing stack order and deck layout. The stack lead (or
an explicitly dragged/expanded slide) is the eligible visible owner; buried
slides are not visible until they become the lead. A transition to expanded or
free layout re-evaluates every mounted slide immediately.

### Presentation and ownership

`isActive` continues to answer canvas-versus-presentation ownership. Presentation
activity implies visible activity for the presented slide. Canvas activity is
`isActive && isVisible`; there must still be at most one disposable owner per
logical slide. A canvas slide that is active but outside the viewport pauses;
switching to presentation retires the canvas owner before presentation work
starts, regardless of the canvas slide's last visibility result.

### Hysteresis and transitions

Use separate enter and exit geometry thresholds: enter through an expanded
overscan rectangle and remain eligible until the slide leaves a smaller exit
rectangle. Keep thresholds in one lifecycle-visibility policy with explicit
tests; do not scatter pixel constants through slides. Geometry changes from
scroll/pan, drag, zoom, resize, layout-mode changes, and deck expansion must
re-evaluate synchronously at the next safe commit. A short coalescing step is
allowed to prevent resize/scroll storms, but visibility must not flap on a
single boundary sample.

## Geometry mechanism

Prefer an `IntersectionObserver` rooted at the canvas viewport with the enter
overscan margin, supplemented by the existing layout/camera measurements for
stack occlusion and transformed-coordinate correctness. If transformed canvas
geometry makes observer ratios unreliable, use an equivalent centralized
geometry controller driven by viewport resize, camera/layout transitions, and
the canvas's existing gesture state. Do not add one independent animation loop
or observer per slide, and do not use visibility observation to mount or unmount
content.

Visibility changes must be delivered through the existing lifecycle context (or
a narrowly additive visibility field), with stable inactive/visible reasons for
tests and diagnostics. Existing consumers that only need ownership continue to
work unchanged until opted into viewport gating.

## DOM accessibility and focus

Viewport pause is not DOM culling: an offscreen canvas slide remains mounted and
is not automatically given `aria-hidden` or `inert`. Existing canvas ownership
still controls accessibility and inertness when presentation is active. A
focused element, active pointer capture, or an in-flight drag receives a
temporary visibility grace period until it is released or focus leaves; cleanup
must then recompute visibility and retire disposable work. Focus handoff between
canvas and presentation remains governed by the existing host contract.

## Progressive rollout

1. Extend host/visibility tests with free, stacked, transformed, drag, resize,
   focus, and presentation-transfer fixtures. Prove hysteresis and no duplicate
   owners before changing a production slide.
2. Pilot `spectra-life`: move generation/grid and timing refs outside the
   active effect, pause rAF/paint/observer/pointer work when invisible, and
   resume from the retained generation with a bounded first frame.
3. Opt existing rAF/WebGL consumers into the same signal in separate small
   slices (Bounce, Clockwork, Plasma, and The Lab Attention), preserving their
   current scene-local continuity rules and reduced-motion behavior.
4. Add media/async consumers only after their own lifecycle pilots remain green.
   Static slides do not change behavior.

## Acceptance criteria

- Free/unstacked slides pause outside the exit band and resume inside the enter
  band without state reset or boundary thrash.
- Collapsed/stacked buried slides do not animate merely because their rectangles
  intersect the viewport; lead/drag/expand transitions update ownership.
- An active presented slide animates independent of canvas viewport geometry;
  its covered canvas copy owns no disposable work.
- Scroll/pan/zoom/resize, drag, layout changes, and rapid transfers leave no
  stale observers, callbacks, pointer captures, or duplicate resource owners.
- Focus and accessibility behavior remains unchanged except for the existing
  ownership/inertness handoff; offscreen pause never becomes automatic DOM
  removal.
- Life retains generation/grid and resumes without catch-up burst or reseed;
  controlled rAF tests and addressed browser evidence agree.
- Browser evidence covers a free slide entering/leaving overscan, a stacked
  buried/lead transition, presentation transfer, and a focused/dragged slide
  crossing a boundary. DOM/console probes are preferred; use a fresh server for
  geometry or GL changes.

## Non-goals and decisions

This plan does not rewrite renderers, introduce generic persistence or a shared
session store, mount/cull slides, change static-slide behavior, redefine
document-hidden policy, or decide one-live-instance/canvas-proxy architecture.
It does not make viewport visibility a substitute for `isActive` ownership.

## Recorded implementation decisions

- The host policy enters at 96 CSS pixels of overscan and exits at 192 CSS
  pixels. The wider exit band is the hysteresis guard against pan, resize, and
  layout-transition thrash.
- Visibility grace covers keyboard focus, active pointer capture, and an
  in-flight drag. Lost capture, focus exit, drag completion, and scene
  deactivation immediately return ownership to geometry.
- Collapsed decks expose only their computed stack lead; a dragged card is the
  temporary eligible owner. Expanded/free layouts evaluate each mounted slide
  independently, so nested expansion does not create a second occlusion rule.
- Life retains its grid, generation, and timing debt. Resuming paints the
  retained state and then advances on the normal 110 ms schedule; it never
  fast-forwards elapsed offscreen time or re-seeds solely because visibility
  changed.
