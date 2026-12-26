---
kind: plan
status: living
updated: 2026-08-07
---
# Spectra Bounce lifecycle pilot

## Scope

Make `BounceSlide` consume the shared slide lifecycle contract. Its DOM rAF,
`ResizeObserver`, and corner-flash timeout exist only for the active owner and
are fully retired on inactivity and unmount. Preserve the existing
reduced-motion centered still.

## Non-goals

Do not change Bounce geometry, color, visual styling, host lifecycle API, or
other Spectra slides. Do not synchronize position between canvas and
presentation instances.

## Acceptance

- An inactive instance owns no rAF, observer, or pending flash timeout.
- Active-to-inactive transfer cancels work; reactivation starts one owner.
- StrictMode replay and unmount leave no pending callbacks or observers.
- Reduced motion remains a centered still with no animation loop.

## Validation

Add focused controlled-clock tests for active transfer, resize cleanup,
corner-flash timeout cleanup, reduced motion, and StrictMode. Run the focused
Vitest file, then report its result and clean commit scope for Anchor review.
