---
kind: spec
status: living
updated: 2026-07-03
---
# Canvas-native controls design

## Goal

Define Shuttle's first shared control language and design-language seed around the infinite canvas. The canvas is not a backdrop behind the app. It is the working environment where presentations, scenes, camera routes, administrative views, generated artifacts, and collaboration evidence all live.

The first refinement should make it fast to create scenes from a top-down view, attach camera frames to them, and move between those frames with satisfying zoom and pan behavior. Controls stay minimal and summoned. They appear when a hotkey, pointer gesture, or command asks for them, then get out of the way.

## Product Shape

Shuttle should feel like navigating a spatial file system for presentations. At broad zoom levels, the user sees presentation constellations, scene maps, notes, and control surfaces laid out on the canvas. At focused zoom levels, one scene becomes the presentation moment while neighboring scenes remain visible enough to preserve place.

There is no permanent command panel. Persistent chrome should stay limited to lightweight orientation evidence such as the current scene, frame, position, scale, and route state. Richer controls are summoned near the current attention point or live as canvas regions the user can zoom to.

Administrative views should follow the same rule as scenes: if a presentation library, route editor, style guide, or inspection surface is needed, it should have a place on the canvas. The camera can move there instead of opening a separate product mode.

## Shared Language

The durable glossary lives in [Canvas Language](../canvas-language.md). This spec introduces the first terms:

- `Canvas` - the shared spatial world that holds every visible working surface.
- `Presentation` - a constellation of scenes, frames, routes, notes, and supporting surfaces.
- `Scene` - a rendered object on the canvas. A scene can be a slide, document, dashboard, media panel, generated artifact, or custom component.
- `Frame` - a camera definition for looking at something: target position, scale, framing intent, and motion preset.
- `Route` - an ordered path through frames.
- `Scale Band` - a zoom range where different affordances become appropriate.
- `Summon` - a temporary UI surface opened by hotkey, pointer gesture, or command.
- `Canvas Address` - a URL-addressable orientation: presentation, scene or frame, scale, and optional motion.
- `Pilot Action` - a named action that a human, Codex, or script can perform through the visible UI.
- `Evidence` - a screenshot plus state readout captured after a pilot action.

## Scale Bands

Scale bands let the same canvas support different kinds of work without changing product modes.

- `World` shows multiple presentations or major work areas.
- `Map` shows one presentation as a constellation of scenes, route paths, notes, and utility surfaces.
- `Focus` centers one scene while keeping adjacent scenes visible at the edges.
- `Detail` lets the user edit internals of a scene or inspect its component state.

The first implementation only needs map and focus bands. World and detail can remain named future bands until the canvas proves the interaction.

## Motion Language

Camera motion should be explicit and named so users can ask for a transition feel directly.

- `Snap` is quick and crisp for fast slide-to-slide movement.
- `Glide` is smooth and moderate for normal presentation flow.
- `Drift` is slow and spatial for orienting or touring a larger canvas region.

Reduced-motion preferences must replace animated camera travel with immediate or simplified movement while preserving final camera state.

## Summoned Controls

Summoned controls should be minimal, local, and dismissible. They are not panels that stay open unless the user pins them later.

Initial summons:

- `Create Scene` opens near the current viewport center and creates a scene at the current attention point.
- `Frame This` creates or updates a frame for the current scene and viewport.
- `Route Next` appends the current frame to the active route.
- `Motion` chooses `snap`, `glide`, or `drift` for the next route move.
- `Jump` searches scenes, frames, presentations, and canvas addresses.

Every summoned control needs keyboard access, visible labels, stable accessible names, and stable test hooks. Codex should be able to operate it through the same UI a user sees.

## Canvas Addressing

The URL should be able to orient the app to a specific place. The initial shape can stay simple:

```text
/?presentation=self-demo&frame=annotation&scale=0.85
```

Later addresses can include route position, motion preset, or canvas coordinates. The point is not deep-link cleverness; it is shared attention. A user and Codex should be able to reopen the exact visual state being discussed.

## Control Language For Codex

Codex should manipulate Shuttle like a person first: click, press hotkeys, type into summoned controls, and capture screenshots. Direct DOM reads are allowed as evidence, but they should not become the product interface.

The app should expose pilot actions through visible controls and semantic contracts:

- Real buttons and form controls for summoned surfaces.
- Descriptive accessible names for commands.
- Stable `data-testid` hooks for high-value controls and state readouts.
- A compact state readout that reports active presentation, scene, frame, route position, x, y, scale, and motion.

A useful automation loop is:

1. Perform a pilot action through the visible browser.
2. Capture a screenshot.
3. Read the compact state output.
4. Report what changed in product terms.

## Design-Language Seed

The visual language should stay calm and canvas-native:

- Let empty space and the grid carry spatial orientation.
- Keep persistent chrome quiet and low-contrast.
- Make summoned controls feel lightweight, precise, and local to the user's attention.
- Use motion to explain movement through space, not to decorate static UI.
- Preserve neighboring scenes during focus whenever possible.
- Avoid making administrative surfaces feel like a separate dashboard product.

The next style guide should define tokens, scene anatomy, summoned-control anatomy, scale-band behavior, motion durations, and browser evidence conventions.

## First Buildable Slice

The first implementation after this spec should add enough UI to try the workflow end to end:

- A small in-memory set of presentations or one presentation with a visible top-down scene map.
- A summoned `Create Scene` flow from the canvas.
- A `Frame This` action that records the current camera view for a scene.
- Route navigation that moves through frames using named motion presets.
- URL orientation for at least one frame or scene.
- State readout and stable hooks for browser-driven evidence.

This slice can remain local and non-persistent. The goal is to make scene creation, camera framing, and route movement tactile enough to judge.

## Deferred

- Multi-user collaboration.
- Persistent storage.
- Full route timeline editing.
- Drag-to-reorder route UI.
- Scene internals editing at detail scale.
- Export to image, PDF, video, or static site.
- Performance virtualization for large canvases.
