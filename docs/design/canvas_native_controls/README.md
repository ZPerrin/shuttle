---
kind: design
status: living
updated: 2026-07-03
---
# Canvas Native Controls - Design Package

This package is the first reusable design package for Shuttle's canvas-native control language. It adapts the structure of the Jack Workshop design system: a canonical token file, a browsable design-system page, a README contract, and a reference area for future prototypes.

## Files

| file | purpose |
|---|---|
| [design-system/tokens.css](design-system/tokens.css) | Canonical CSS custom properties for the design direction |
| [design-system/index.html](design-system/index.html) | Living design-system page for visual review |
| [design-system/README.md](design-system/README.md) | Contract for tokens, components, hotkeys, and implementation notes |
| [reference/README.md](reference/README.md) | Reference area for canvas-control prototypes that become fidelity targets |

## Fidelity

Medium-high fidelity. This pass defines the visible language and the control vocabulary, but it is still a design artifact. Treat the specimens as targets for the next implementation plan, not as production code to copy blindly.

## Direction

Shuttle should feel architectural, canvas-native, and tactile:

- The canvas is the primary surface.
- Persistent chrome stays quiet.
- Controls are summoned near the current attention point.
- Camera frames and routes are explicit design objects.
- Scale bands decide what affordances appear.
- Browser evidence should pair a screenshot with a compact state readout.

## Recommended Order

1. Review [design-system/index.html](design-system/index.html) in the browser.
2. Read [design-system/README.md](design-system/README.md).
3. Compare terms against [../../canvas-language.md](../../canvas-language.md).
4. Use the component specimens to plan the first scene-creation and frame-routing slice.
5. Promote repeated browser evidence steps into scripts once the flow stabilizes.
