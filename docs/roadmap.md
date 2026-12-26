---
kind: roadmap
status: living
updated: 2026-12-26
---
# Roadmap

Pinned releases are minor contracts. Patch releases nest beneath them (`0.1.x`,
`0.2.x`) without pulling the next minor's scope forward.

## Last Turn

The `0.2.0` lifecycle work was closed for landing: explicit slide ownership,
the staged consumer migration, and the viewport-aware pause contract with its
first pilot. The roadmap was reconciled against the code, and unfinished
lifecycle slices moved to the follow-through queue.

## Next Turn

**0.2.0-D1 - Direction review.** Use Shuttle again before choosing the next
investment: review the optimization and refactoring candidates below and pick
one from evidence. No refactor is precommitted.

## Options

- **0.2.0-D1 - Direction review.** Choose the next optimization or refactor.
- **0.2.0-D2 - Manim template.** Decide whether the mathematical-visualization
  template joins `0.2.0`; it is built but not part of this line yet.
- **0.2.0-P1 - Lifecycle tail.** Finish the Freight and viewport-pause slices.

## 0.1.0 - Initial Release

**Status: delivered.**

### Ready Scope

- Browser-native presentations authored on the Canvas Scene and played fullscreen
  in the Presentation Scene.
- App and CLI Create flows for blank, test-bench, and diagram slides.
- Committed deck drawings with cross-deck drill-down.
- Single-file deck artifacts and shipped demo decks that double as examples.
- Published deck viewer mobile pass: touch-friendly previous/next controls,
  horizontal swipe navigation where the slide content does not own the gesture,
  and an exit affordance for linked drill-downs.
- Diagram authoring with explicit persistence: **Save to deck** commits without
  leaving, and **Preview** commits then exits. Autosave is not part of `0.1.0`.
- Pages-hosted Drawn Overview is live from the prepared workflow and README
  route.
- Projection-card treatment, the Lab demonstration against live alternatives,
  spatial navigation, smooth transitions, and overview framing are validated.
- CORS hardening for every `/__shuttle/*` write endpoint is closed.
- Initial metadata-gated authored-content deletion is in place: protected demo
  decks fail closed, user-authored stamped content can be deleted, and git
  remains undo for the `0.1.0` pass.
- Open-source hygiene baseline is in place: MIT license, package metadata, Node
  24 engine, Biome gate, and CI workflow.

### Final Release Decisions

Closed at release freeze: the coordinated history rewrite was executed and
pushed, `SECURITY.md` was removed without replacement, and contribution/code of
conduct files remain out of `0.1.0`.

### 0.1.x

Reserved for narrow fixes against `0.1.0`; no feature bundle is precommitted.

## 0.2.0 - Lifecycle And Authoring Follow-Through

**Status: lifecycle scope complete; release not yet cut.**

### Ready Scope

- Explicit slide lifecycle ownership: the canvas and presentation copies of a
  slide are separate instances with scene-local state, and only the active owner
  runs disposable work.
- Migrated owners: `DiagramSlide`, the test bench and chrome interactions,
  Spectra (Plasma, Bounce, Life), Clockwork, Freight's reel and chime, and The
  Lab's attention study.
- Viewport-aware activity: the canvas reports when a slide is offscreen or
  buried in a stack, with overscan hysteresis and grace for focus and drags.
  Spectra Life is the first slide to pause on it.
- New decks: Websites and Jack Prototypes.

### Contract As Shipped

- `0.2.0` ships the explicit dual-instance contract. Moving to one live instance
  with a canvas proxy remains an open architecture question for D1.
- Offscreen slides pause; they are not unmounted.

### Open Before Release

- **Manim template (0.2.0-D2).** The only additional template under
  consideration. Weigh its dependency footprint, its open audit advisories, and
  a roughly 16 MB single-file export for decks that use it.

### Follow-Through Queue

- **Lifecycle tail.** Gate Freight's size readouts, GIF, and looping CSS motion,
  plus The Lab's `SlideCard` loops, on slide ownership. The GIF still needs a
  decision: remove its source while inactive, or show a static poster.
- **Viewport-pause adoption.** Move Bounce, Plasma, Clockwork, and The Lab's
  attention study from the ownership gate to the viewport-aware gate.
- **Excalidraw template polish.** Optionally align the author overlay to the
  presentation letterbox. A context-menu binding entry still requires an
  upstream patch or maintained fork.
- **Derive camera targets.** Remove stored target projections, decide whether
  deck-authored targets remain, and fix addressless resize staleness with
  browser evidence.
- **Scatter persistence posture.** Decide whether temporary canvas scatter
  survives restart or becomes opt-in/session-scoped.
- **Rail-shelf validation.** Cover surface toggles, keymap, theme persistence,
  drag write-back, prime animation, layout persistence/reset, drawer depth, and
  strip alignment.
- **Shareable lab state.** Make bench tint and tuning URL-addressable, now that
  the cross-scene ownership contract is explicit.
- **Deletion follow-through.** Build on the narrow `0.1.0` delete/un-author pass
  with richer persistence, recovery, and management only where real use
  demonstrates the need.
- **Seamless post-create navigation.** Investigate dynamic deck/module discovery
  or an equivalent authoring architecture so newly created decks and slides can
  appear without a full-page reload; keep the current reload for `0.1.0`.
- **Canvas selection.** Pair marquee selection with deletion follow-through;
  first relocate empty-canvas mouse pan to explicit pan gestures.
- **Structural draw-down.** Decompose `CanvasScene` and `App.test`, consolidate
  deck-focus state and search ownership, split the remaining `ChromeSystem`
  component surface, and derive layout constants including
  `APP_CHROME_SAFE_AREA`.

### 0.2.x

Reserved for narrow fixes against `0.2.0`; later minor work remains unpinned.

## Unpinned Ideas

- Zoom-aware content level of detail, now that lifecycle ownership is explicit.
- Presenter controls: route, viewport, progress, and live edit hooks without
  crowding the Canvas Scene.
- Cross-deck composition beyond drill-down's borrowed-slide packaging.
- One geometry for cards and presentation, only if the measured card/fullscreen
  mismatch becomes a live class of bugs.
- Playwright as a deterministic validation surface around the address contract
  and `window.__shuttle` probe.
