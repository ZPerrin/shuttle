---
kind: roadmap
status: living
updated: 2026-07-06
---
# Shuttle Roadmap

## Now

- Verify the first canvas-native control slice in the live browser: create scene, toggle presentation stage, route next, jump, pan, and zoom.
- Prove the two-context presentation model: scenes remain tactile canvas islands, then render as literal fullscreen HTML pages in the presentation stage.
- Refine summoned controls so they appear closer to the user's current attention point.
- Decide whether the next slice should edit scene interiors or expose a canvas-native route/map surface.

## Ideas

- Infinite canvas as a presentation surface, with authored camera paths rather than only left-to-right slides.
- Material-inspired design language that borrows clarity and token discipline without making every presentation feel like an app dashboard.
- Scene components that can host charts, simulations, embedded tools, code-generated visuals, and narrative panels.
- Project one scene definition into both the infinite-canvas map and a fullscreen HTML stage before adding snapshots or animation bridges.
- Author camera routes as data first, then promote repeated route patterns into timeline or presenter controls.
- Add browser verification scripts once the manual loop repeats: desktop/narrow screenshots, basic control dispatch, and layout checks.
- Use each `weave` closeout to review `warp`, `weave`, and `weft` friction, then graduate repeated setup, review, or merge checks into scripts.
- Presenter controls that expose route, camera, progress, and live edit hooks without crowding the canvas.
- A small harness of scripts and skills that can generate, inspect, and tune presentation artifacts through the browser.
- Export paths later: static site first, then image/PDF/video capture if the live artifact earns them.
- URL-addressable canvas locations so a user and Codex can reopen the same presentation, scene, frame, and scale context.
