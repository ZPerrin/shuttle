---
kind: plan
status: living
updated: 2026-08-07
---
# Clockwork lifecycle pilot

## Scope

Make the five Clockwork plates own their motion only while their host instance
is active. `usePrefersReducedMotion` must not retain a media-query listener for
an inactive plate, and `useIntegratedValue` must not retain a visibility
listener or animation frame. Linkage must retire an in-flight pivot drag by
releasing pointer capture and clearing its disposable drag state on
deactivation.

## Non-goals

Do not change Clockwork's geometry, equations, controls, reduced-motion pose,
or scene-local parameter state. Do not synchronize canvas and presentation,
add shared stores, or change the lifecycle host contract.

## Acceptance

- Each plate uses the shared lifecycle context through the shared motion hooks.
- Inactive instances schedule no rAF and bind neither visibility nor media-query
  listeners; reactivation resumes the existing scene-local animation value.
- A Linkage drag is inert when inactive and a transfer releases any captured
  pointer and clears drag state.
- Focused tests cover inactive/active transfer, listener and frame cleanup, and
  Linkage capture retirement; existing Clockwork smoke and math tests stay
  green.

## Validation and integration

Run the focused Clockwork Vitest files followed by the relevant gate before
integration. Review the implementation as a separate commit that changes only
Clockwork motion/drag source and focused tests. Browser evidence, if needed,
uses a fresh addressed presentation boot and a lifecycle transfer; no
Safari-specific gesture claim is made.
