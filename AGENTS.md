---
kind: readme
status: living
updated: 2026-07-07
---
# AGENTS


## Agentic Guidelines

- Treat the local browser preview as the shared design surface. For visual work, run the app, inspect the rendered result, and iterate against what is actually on screen.
- Prefer platform primitives before libraries: semantic HTML, modern CSS, design tokens, Web Animations API, and View Transition API. Use Motion for React ergonomics; reach for GSAP or Three.js only when a scene needs their power.
- Preserve the hybrid authoring model: a declarative deck outline for flow and camera paths, code components for expressive scenes. Decks are filesystem folders under `decks/<id>/` (a `deck.meta.json` sidecar plus an `index.ts` of scenes/camera/route), discovered by `src/decks/registry.ts`; add a deck by dropping in a folder, and export a shareable bundle with `npm run export -- <deck-id>`.

## Agentic Validation

- Visual completion requires evidence from the browser surface, not just passing code checks.
