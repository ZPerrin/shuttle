---
kind: readme
status: living
updated: 2026-07-25
---
# Clockwork

Clockwork is the default technical demo deck: gears, linkages, an escapement,
and epicycles drawn from math rather than static illustration.

For a user, it demonstrates that a Shuttle deck can be a live technical object:
crisp SVG, responsive motion, and slides that can be inspected on the canvas or
played fullscreen without changing the authored content.

For an agent, it demonstrates the preferred shape for math-heavy slides:
separate the geometry and simulation logic into tested `.ts` modules, render the
result through small React/SVG components, and let `rowDeckContent` and the deck
shape test carry the deck scaffolding.
