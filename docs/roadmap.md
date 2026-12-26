---
kind: roadmap
status: living
updated: 2026-12-26
---
# Roadmap

What's next, and what the next release holds so far. Shipped releases live in
the [release notes](https://github.com/ZPerrin/shuttle/releases).

## Next Turn

A suggestion, not a commitment; anything under Options is fair game.

**Move the camera out of `CanvasScene`.** The whole scene re-renders on every
frame of a camera move, which makes dropped frames easy to introduce.

## Options

- **Use Shuttle for a while.** Let what gets in the way pick the next refactor.
- **Manim template.** Decide whether to ship it. It works, but adds three audit
  advisories and makes decks that use it about 16 MB.
- **Finish slide pausing.** Freight's readouts, GIF, and looping
  animations, and The Lab's card loops, still run while inactive. Only Spectra
  Life pauses offscreen; Bounce, Plasma, Clockwork, and Lab Attention should too.

## 0.3.0

Draft release notes. Add a line when something lands; at release this becomes the
published notes and the section clears for the next version.

- Nothing yet.

## Later

- Split up `CanvasScene` and `App.test`.
- Stop storing camera targets that can be derived, and fix the stale framing
  after a window resize.
- Show new decks and slides without a page reload.
- Select several slides at once; needs mouse panning moved off empty canvas.

## Ideas

Not commitments.

- Simpler slide content when zoomed out.
- Real-browser tests with Playwright, including how smooth camera moves are.
- One live copy of each slide instead of separate canvas and presentation copies.
- Build a presentation from slides across several decks.
- Presenter controls: route, progress, live edits.
- Lab settings in the URL, so a comparison can be shared.
- Fuller deletion: recovery and management beyond git undo.
- Decide whether scattered cards survive a restart.
- Line up the Excalidraw editor with the presentation frame.
- Same shape for cards and fullscreen slides.
- A proper test pass over the side rails.
