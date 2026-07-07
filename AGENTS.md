---
kind: readme
status: living
updated: 2026-07-07
---
# AGENTS

Shuttle is a browser-native presentation lab; agents should prove the product by working in the live artifact.

## Agentic Guidelines

- Treat the local browser preview as the shared design surface. For visual work, run the app, inspect the rendered result, and iterate against what is actually on screen.
- Keep the first self-demo concrete. Build a real presentation experience first; extract framework surfaces only after repeated use proves the shape.
- Prefer platform primitives before libraries: semantic HTML, modern CSS, design tokens, Web Animations API, and View Transition API. Use Motion for React ergonomics; reach for GSAP or Three.js only when a scene needs their power.
- Preserve the hybrid authoring model: a declarative deck outline for flow and camera paths, code components for expressive scenes. Decks are filesystem folders under `decks/<id>/` (a `deck.meta.json` sidecar plus an `index.ts` of scenes/camera/route), discovered by `src/decks/registry.ts`; add a deck by dropping in a folder, and export a shareable bundle with `npm run export -- <deck-id>`.
- Promote repeated manual steps into scripts or skills when the workflow becomes stable. Leave exploratory moves in prose until they are worth making deterministic.
- Honor accessibility while designing motion. Respect reduced-motion preferences and keep keyboard navigation viable for presenter controls.
- Keep docs short and current. Update `docs/roadmap.md` when the next action or active ideas change.

## Agentic Validation

- Docs: run the harness doc linter before claiming documentation is clean.
- Frontend: once the app scaffold exists, run the project build and verify the live preview for visual changes.
- Visual completion requires evidence from the browser surface, not just passing code checks.
