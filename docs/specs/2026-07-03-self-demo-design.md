---
kind: spec
status: living
updated: 2026-07-03
---
# Self-demo design

## Goal

Build the first Shuttle slice as an infinite-canvas presentation workbench. The slice proves the feel of a browser-native canvas and gives agents stable nouns to edit conversationally: scene, viewport, camera target, command, token, motion preset, and renderer.

This is not a narrated deck. It is the working surface future presentations will be built on.

## Product Shape

The initial screen is the canvas. Sample scenes sit on a large coordinate plane and demonstrate the first registry primitives: title/content surface, annotation, data placeholder, media/embed placeholder, and custom scene placeholder.

The UI stays light. Chrome appears as overlays for command/help state, current viewport status, and selected scene context. There is no style dashboard in the first slice. Style and animation are edited through named files and presets so an agent can change them directly.

## Architecture

- `src/app/` owns the app shell, command dispatcher, keyboard bindings, and overlay chrome.
- `src/canvas/` owns viewport state, pointer gestures, pan/zoom math, camera helpers, and canvas layout.
- `src/scenes/` owns the scene registry and primitive scene components.
- `src/story/` owns the declarative canvas definition: scenes, positions, dimensions, camera targets, and route stubs.
- `src/styles/` owns design tokens and motion presets, emitted as CSS custom properties.
- `src/renderers/` owns the `SceneRenderer` boundary. The first renderer is DOM. Canvas, WebGL, and Three.js renderers are deferred but named as future adapters.

Data flows from story definition to scene registry to `SceneRenderer` to `CanvasPlane`. Runtime viewport state owns `x`, `y`, and `scale`; gestures and commands update that state.

## Interaction

The first interaction layer should make the canvas feel tactile:

- Pointer drag pans the canvas.
- Wheel or trackpad gesture zooms around the pointer.
- Keyboard shortcuts zoom in, zoom out, reset the viewport, toggle chrome, open the command palette, and focus sample scenes.
- Camera targets exist as data but do not dominate the experience.
- Reduced-motion preference disables nonessential animated camera movement.

The command palette starts small and dispatches named commands such as `zoom.in`, `zoom.out`, `canvas.reset`, `chrome.toggle`, and `scene.focus.next`.

## Visual System

The visual system starts as code, not controls:

- Tokens define color, type, spacing, shape, elevation, and motion.
- Motion presets define durations and easing for viewport moves and overlay transitions.
- Primitive scenes use tokens consistently enough to make style iteration cheap.
- Bespoke scenes can ignore primitives when needed, but they should still receive token and viewport context.

The first palette should avoid a single-hue theme. It should feel web-native, crisp, and presentation-capable without becoming a dashboard.

## Testing And Verification

The first implementation must support:

- Type checking and production build.
- Focused unit tests for viewport math if the test stack is added in the first plan.
- Manual browser verification for pan, zoom, reset, command palette, scene focus, and reduced-motion behavior.
- A running local preview URL for collaborative inspection.

Visual completion requires inspecting the browser artifact, not only passing code checks.

## Deferred

- Persistent authoring state.
- Dragging scenes to new positions.
- Full route editor.
- Export to PDF, image, or video.
- Canvas/WebGL/Three renderer implementation.
- Style dashboard or theme editor UI.
