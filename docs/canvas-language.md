---
kind: reference
status: living
updated: 2026-07-03
---
# Canvas Language

This is Shuttle's shared language for visual work on the infinite canvas. Use these terms in product discussion, code names, command labels, tests, and browser evidence.

## Spatial Terms

- `Canvas` - the shared spatial world that holds visible working surfaces.
- `Presentation` - a constellation of scenes, frames, routes, notes, and supporting surfaces.
- `Scene` - a rendered object on the canvas.
- `Frame` - a camera definition for looking at a scene or region.
- `Route` - an ordered path through frames.
- `Scale Band` - a zoom range where different affordances become appropriate.
- `Canvas Address` - a URL-addressable orientation to a presentation, scene or frame, scale, and optional motion.

## Scale Bands

- `World` - multiple presentations or major work areas.
- `Map` - one presentation as a scene constellation with route paths and notes.
- `Focus` - one scene centered with adjacent scenes still present.
- `Detail` - an editable or inspectable interior of a scene.

## Motion Presets

- `Snap` - quick, crisp movement for fast scene changes.
- `Glide` - smooth, moderate movement for normal presentation flow.
- `Drift` - slow movement for spatial orientation or tours.

## Control Terms

- `Summon` - a temporary UI surface opened by hotkey, pointer gesture, or command.
- `Pilot Action` - a named action that a human, Codex, or script can perform through visible UI.
- `Evidence` - a screenshot plus state readout captured after a pilot action.

Initial pilot actions:

- `Create Scene` - summon scene creation at the current attention point.
- `Frame This` - save the current camera view as a frame.
- `Route Next` - append the current frame to the active route.
- `Set Motion` - choose `snap`, `glide`, or `drift`.
- `Jump` - orient to a scene, frame, presentation, or canvas address.

## Evidence Loop

1. Perform a pilot action through the visible browser.
2. Capture a screenshot.
3. Read active presentation, scene, frame, route position, x, y, scale, and motion.
4. Report the change using canvas-language terms.
