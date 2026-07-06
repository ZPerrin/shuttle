---
kind: charter
status: living
updated: 2026-07-06
---
# Shuttle Charter

## Project Vision

Shuttle is a browser-native presentation lab for building live, expressive presentation software with an agent in the loop. It treats the browser as both the presentation runtime and the shared design surface: the place where humans and agents inspect, revise, and prove the artifact.

The core product bet is that a presentation can be more than a sequence of static slides. Shuttle should support a tactile infinite-canvas map for arranging and understanding a presentation, while preserving a fullscreen HTML stage where each scene can use the full expressiveness of the web: semantic HTML, CSS, SVG, JavaScript, charts, simulations, media, and interactive controls.

The durable shape is a two-context model:

- `Canvas` is the authoring and orientation space. Scenes appear as bounded, draggable, zoomable objects with representative preview envelopes.
- `Stage` is the presentation space. A scene renders as a real responsive HTML page in the viewer's actual viewport.
- `Camera zoom` changes how large a scene appears on the canvas. It should not change the scene's internal responsive layout.

## Product Principles

- Build the real presentation experience first, then extract framework surfaces after repeated use proves the need.
- Keep scenes web-native. Prefer platform primitives before libraries, and let complex scene components use code when code is the honest medium.
- Preserve responsive fullscreen presentation. The canvas preview may be constrained, but the stage should adapt naturally to laptops, desktops, projectors, and other browser viewports.
- Make the canvas tactile and legible. Zoomed-out scenes need stable preview bounds so authors can compare, arrange, and navigate them spatially.
- Keep agent collaboration grounded in the live artifact. Visual work is not complete until it has been inspected in the browser surface.
- Maintain accessibility as the product grows: semantic regions, keyboard-presenter controls, and reduced-motion respect are part of the foundation.

## Current Architectural Bet

Use a responsive scene component in two render contexts:

- In canvas mode, render the scene into a controlled preview envelope, such as a desktop-like layout profile. The infinite canvas camera can scale that envelope up or down without forcing internal reflow.
- In stage mode, render the same scene into the actual viewport. This is where responsive layout, container queries, and full HTML/JavaScript interactivity should be allowed to breathe.

This keeps the map stable without reducing Shuttle to fixed-aspect slides. The canvas shows a dependable preview; the stage remains a live web page.

## Open Questions

- What preview profiles should the canvas support first: desktop only, or desktop plus laptop/tablet?
- Should a scene declare its preferred preview envelope, or should the presentation own a global default?
- How much visual continuity should exist between a canvas preview and fullscreen stage entry?
- When does a scene need a lightweight canvas proxy instead of rendering the full live component twice?
