---
kind: readme
status: living
updated: 2026-07-25
---
# Drawn Overview

Drawn Overview is Shuttle's public entry deck: one Excalidraw-style map that
routes into the other shipped demos.

For a user, it demonstrates a drawn presentation surface with clickable
drill-down paths into authored slides from several decks, exported as one
self-contained HTML artifact.

For an agent, it demonstrates the drawing sidecar contract. The committed
`deck.drawing.json` is the editable source, `deck.drawing.svg` is the shipped
face, and cross-deck bindings are declared by the baked SVG data attributes
rather than hand-authored imports. This deck is intentionally unanchored, so
Create-stamped slide appends should target another deck.
