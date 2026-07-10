---
kind: reference
status: living
updated: 2026-07-10
---
# Canvas Language

This is Shuttle's shared language for visual work on the infinite canvas. Use these terms in product discussion, code names, command labels, tests, and browser evidence.

## Spatial Terms

- `Canvas` - the shared spatial world that holds visible working surfaces.
- `Presentation` - a constellation of scenes, frames, routes, notes, and supporting surfaces.
- `Scene` - a rendered object on the canvas.
- `Active Scene` - the scene that route, stage, and deck commands treat as the current subject.
- `Frame` - a camera definition for looking at a scene or region.
- `Presentation Stage` - a fullscreen HTML render context for presenting a scene.
- `Route` - an ordered path through frames.
- `Route Graph` - the route drawn as a directed graph whose nodes are the slides themselves: dashed, flow-drifting edges from card to card, re-threading live as cards shuffle.
- `Slot` - a stable canvas position in a deck's constellation, occupied by whichever scene holds that route index.
- `Orphan` - a framed scene outside the chain: dashed shell at rest, free to move, ready to splice back in.
- `Tether` - the break-loose radius: within it a dragged card reorders or splices; beyond it the chain lets go.
- `Deck Layout` - the current spatial arrangement of scenes on the canvas.
- `Stack Layout` - a deck layout where scenes overlap like cards and the active scene is visually on top.
- `Unstacked Layout` - a deck layout where scenes sit in first-to-last order on a horizontal row.
- `Scale Band` - a zoom range where different affordances become appropriate.
- `Canvas Address` - a URL-addressable orientation to a presentation, scene or frame, deck layout, view mode, camera position, and scale.

## Scale Bands

- `World` - multiple presentations or major work areas.
- `Map` - one presentation as a scene constellation with route paths and notes.
- `Focus` - one scene centered with adjacent scenes still present.
- `Detail` - an editable or inspectable interior of a scene.

## Control Terms

- `Summon` - a temporary UI surface opened by hotkey, pointer gesture, or command.
- `Pilot Action` - a named action that a human, Codex, or script can perform through visible UI.
- `Evidence` - a screenshot plus state readout captured after a pilot action.

Initial pilot actions:

- `Create Scene` - summon scene creation at the current attention point.
- `Toggle Presentation Stage` - promote the current scene into the fullscreen stage or return to the canvas.
- `Route Next` - append the current frame to the active route.
- `Reorder Deck` - drag a scene card between two others on the zoomed-out map; the route, every card, and the graph re-seat together (also `[` / `]` and the palette).
- `Break a Card Loose` - pull a routed card past the tether: its edges strain, snap with a burst, and the chain closes ranks behind it.
- `Splice a Card In` - drop a framed orphan near the chain: forming edges preview the splice and the chain bends through the drop point.
- `Remove Route Stop` - drop a stop from the route via the palette; its edges cut and the card reads as an orphan.
- `Stack/Unstack Deck` - toggle between card-stack and horizontal-row deck layouts while preserving active scene and zoom context.
- `Stage Scene` - click a map-scale scene to open it on the presentation stage while preserving its canvas return context; scene controls remain interactive at closer scales.
- `Jump` - orient to a scene, frame, presentation, or canvas address.

## Evidence Loop

1. Perform a pilot action through the visible browser.
2. Capture a screenshot.
3. Read active presentation, scene, frame, route position, deck layout, view mode, x, y, and scale.
4. Report the change using canvas-language terms.
