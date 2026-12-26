---
kind: roadmap
status: living
updated: 2026-12-26
---
# Roadmap

What's next. Shipped work lives in git and the
[release notes](https://github.com/ZPerrin/shuttle/releases).

## Last Turn

`0.2.0` slide lifecycle work finished and ready to land.

## Next Turn

**0.2.0-D1 - Pick a direction.** Use Shuttle, then choose one optimization or
refactor. Leading candidate: move the camera out of `CanvasScene`, which
re-renders the whole scene on every frame of a camera move.

## Options

- **0.2.0-D1 - Pick a direction.** See above.
- **0.2.0-D2 - Manim template.** In or out of `0.2.0`. It works, but adds three
  audit advisories and makes decks that use it about 16 MB.
- **0.2.0-P1 - Finish slide pausing.** Freight's readouts, GIF, and looping
  animations, and The Lab's card loops, still run while inactive. Only Spectra
  Life pauses offscreen; Bounce, Plasma, Clockwork, and Lab Attention should too.

## Later

- Split up `CanvasScene` and `App.test`.
- Stop storing camera targets that can be derived, and fix the stale framing
  after a window resize.
- Show new decks and slides without a page reload.
- Select several slides at once; needs mouse panning moved off empty canvas.
- Presenter controls.
