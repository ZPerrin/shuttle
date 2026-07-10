---
kind: readme
status: living
updated: 2026-07-10
---
# AGENTS


## Agentic Guidelines

- Treat the local browser preview as the shared design surface. For visual work, run the app, inspect the rendered result, and iterate against what is actually on screen.
- Prefer platform primitives before libraries: semantic HTML, modern CSS, design tokens, Web Animations API, and View Transition API. Use Motion for React ergonomics; reach for GSAP or Three.js only when a scene needs their power.
- Preserve the hybrid authoring model: a declarative deck outline for flow and camera paths, code components for expressive scenes. Decks are filesystem folders under `decks/<id>/` (a `deck.meta.json` sidecar plus an `index.ts` of scenes/camera/route), discovered by `src/decks/registry.ts`; add a deck by dropping in a folder, and export a shareable bundle with `npm run export -- <deck-id>`.
- Avoid sibling modules whose names differ only by case; extensionless imports can resolve to the wrong file on case-insensitive filesystems.

## Agentic Validation

- Visual completion requires evidence from the browser surface, not just passing code checks.
- Gate code changes from the active worktree root with both `npx tsc -b` and `npm test`.
- Test animated camera math with a controlled `requestAnimationFrame` clock; keep App-level assertions synchronous through the reduced-motion seam.
- Use stylesheet contract tests for layout and motion invariants that jsdom cannot compute.
- For camera and drag behavior, open a fresh addressed state and keep each browser scenario self-contained. Verify the visual result alongside the state readout and a before/after geometry or transform assertion.
