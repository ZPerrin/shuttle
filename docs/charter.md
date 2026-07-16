---
kind: charter
status: living
updated: 2026-07-15
---
# Shuttle Charter

## Project Vision

Shuttle is a browser-native presentation lab for building live, expressive presentation software with an agent in the loop. It treats the browser as both the presentation runtime and the shared design surface: the place where humans and agents inspect, revise, and prove the artifact.

The core product bet is that a presentation can be more than a sequence of static slides. Shuttle keeps a tactile infinite canvas for arranging and understanding a presentation, while preserving a fullscreen presentation scene where each slide is a real web page with the full expressiveness of the platform: semantic HTML, CSS, SVG, JavaScript, charts, simulations, media, and interactive controls.

The durable shape is a two-scene model — the viewport renders one scene at a time:

- The `canvas scene` is the authoring and orientation view: the canvas top-down, slides appearing as bounded, draggable, zoomable objects with representative preview envelopes.
- The `presentation scene` is the presentation view: one slide rendered as a real responsive HTML page in the viewer's actual viewport.
- `Viewport zoom` changes how large a slide appears in the canvas scene. It never changes the slide's internal responsive layout.

## Product Principles

- Build the real presentation experience first, then extract framework surfaces after repeated use proves the need.
- Keep slides web-native. Prefer platform primitives before libraries, and let complex slide components use code when code is the honest medium.
- Preserve responsive fullscreen presentation. The canvas-scene preview may be constrained, but the presentation scene should adapt naturally to laptops, desktops, projectors, and other browser viewports.
- Make the canvas tactile and legible. Zoomed-out slides need stable preview bounds so authors can compare, arrange, and navigate them spatially.
- Keep agent collaboration grounded in the live artifact. Visual work is not complete until it has been inspected in the browser surface.
- Maintain accessibility as the product grows: semantic regions, keyboard-presenter controls, and reduced-motion respect are part of the foundation.

## Current Architectural Bet

Use one responsive slide component in both scenes:

- In the canvas scene, render the slide into a controlled preview envelope, such as a desktop-like layout profile. The viewport can scale that envelope up or down without forcing internal reflow.
- In the presentation scene, render the same slide into the actual viewport. This is where responsive layout, container queries, and full HTML/JavaScript interactivity should be allowed to breathe.

This keeps the map stable without reducing Shuttle to fixed-aspect slides. The canvas scene shows a dependable preview; the presentation scene remains a live web page.

## Open Questions

- What preview profiles should the canvas scene support first: desktop only, or desktop plus laptop/tablet?
- Should a slide declare its preferred preview envelope, or should the presentation own a global default?
- How much visual continuity should exist between a canvas-scene preview and the flip into the presentation scene?
- When does a slide need a lightweight canvas proxy instead of rendering the full live component twice?
