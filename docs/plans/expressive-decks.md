---
kind: plan
status: living
updated: 2026-07-12
---
# Expressive demo decks

Three new decks replace the retired `demo` deck and sit beside `instrument` as shipped
examples of what a browser-native presentation can be. Each deck argues for the product
from a different angle:

- **deep-time** — *narrative*: a data story with an emotional payoff. Slides as evidence
  you can interrogate, not pictures of evidence.
- **clockwork** — *simulation*: machines drawn from math. The slide does not show a
  mechanism; it **is** the mechanism.
- **springs** — *the medium itself*: a deck about interface motion that demonstrates
  every concept on its own body, built on `motion/react`.

## RSI experiment: creative-direction delegation

This slice is also an experiment for the loom loop. Shape: the orchestrator authors
per-deck creative briefs (this file) with shared house conventions, then dispatches one
subagent per file-disjoint deck folder in parallel. Subagents own `decks/<id>/` and
`src/decks/<id>.test.ts` plus scoped checks; the orchestrator owns registry rewiring,
`App.test.tsx`, the full gate, browser evidence, and commits. Weave should score: did
parallel creative delegation produce ship-quality expressive scenes without orchestrator
rework exceeding one focused fix pass per deck?

## House conventions (all decks)

- A deck is `decks/<id>/` containing `deck.meta.json` (`id` must equal the folder name),
  `index.ts` default-exporting `DeckContent`, and a `scenes/` folder of components + CSS.
  Follow `decks/instrument/` as the model. Never author a `deck.layout.json` (machine-written).
- Scenes are 960×540 (`CANVAS_SLIDE_SIZE`). Arrange cards in a row
  (`index * (width + DECK_ROW_GAP)`) or a small constellation; route order = narrative order;
  one camera target per scene centered on it at scale 1.
- Scene ids are readable slugs: `<deck>-<slug>`. Every scene sets `searchText` covering the
  words a human would hunt for.
- Content renders in two containers: on canvas inside a padded card shell
  (`.scene > .scene-content`, a light panel with padding), and on stage full-bleed inside
  `.presentation-stage-surface` at the viewer's real viewport. Author the content root at
  `width: 100%; height: 100%; overflow: hidden` with its own background, and make internal
  layout fluid (clamp(), %, flex/grid) so both containers look intentional. Note the legacy
  `.scene.scene-custom` reset in instrument.css is dead CSS — do not copy it.
- Scope all CSS under `[data-scene-id^="<deck>-"]` or deck-prefixed class names; never
  restyle `.scene`, `.presentation-stage`, or global tokens. Fonts: use
  `var(--shuttle-type-display-family)` / `var(--shuttle-type-mono-family)` or system stacks.
  No external assets of any kind (single-file export must stay self-contained).
- Interactive controls must not fight canvas gestures: on every button/slider/draggable,
  stop propagation on pointerdown and click (see `decks/instrument/scenes/interaction.ts`).
- Respect `prefers-reduced-motion`: gate autonomous animation behind the media query with a
  meaningful static or single-step fallback. Pause rAF loops when `document.hidden`; clean
  up all loops/listeners on unmount. At most one rAF loop per scene.
- `motion@12` is installed; import from `"motion/react"`. Use it where it earns its place.
- Tests: `src/decks/<id>.test.ts` mirroring the shape of the deck content tests
  (ids in order, slide-sized scenes, one camera target + route entry per scene, unique ids).
  Pure logic extracted to `decks/<id>/scenes/*.ts` gets small colocated unit tests. UI
  smoke-tests are welcome but keep jsdom limits in mind (no real rAF/layout).
- Scoped gate before reporting done: `npx tsc -b` and
  `npx vitest run src/decks/<id>.test.ts decks/<id>` from the worktree root.
- Do not touch: `package.json`, other decks, anything in `src/` besides your one test file.

## Deck briefs

### deep-time — "Deep Time" (5 scenes, becomes the default deck)

A quiet, humbling data story: Earth is 4.54 billion years old and everything we care about
happened in the last breath. Palette: near-black warm charcoal, amber/fossil accents,
strata browns through Cambrian teals; serif display type for numbers, mono for annotations.
Feels like a natural-history plate, not a dashboard.

1. `deep-time-title` — The number **4,540,000,000** is the whole slide, counting up fast
   then decelerating to land (reduced-motion: already landed); "years of Earth" beneath.
   Faint drifting starfield or strata gradient.
2. `deep-time-strata` — The timeline as horizontal rock strata, eons sized to true
   proportion (Hadean/Archean/Proterozoic/Phanerozoic). Click an eon to expand it and read
   its span and one-line story; the Phanerozoic — all complex life — is a startlingly thin
   band.
3. `deep-time-clock` — Earth's history as a 24-hour clock face (SVG). Play/scrub a day;
   events light up at true times: first life ~04:00, photosynthesis morning, land plants
   ~21:52, dinosaurs ~22:56 (gone 23:39), humans arrive in the final ~minute, recorded
   history in the last tenth of a second. The readout narrates as the hand sweeps.
4. `deep-time-extinctions` — The five mass extinctions as an animated diversity curve with
   sharp pulses (SVG path). Click a pulse for its card: name, when, ~% of genera lost,
   suspected cause. A quiet note that the curve's last uptick is us.
5. `deep-time-you` — The payoff. The full 4.54 Ga as a bar spanning the slide; a "zoom in"
   interaction magnifies the right edge repeatedly (×10 steps with a running scale readout)
   until recorded history (~5,000 yr) is visible — then a final line: it never becomes more
   than a hairline. End on a single sentence.

### clockwork — "Clockwork" (5 scenes)

The poetry of machines: everything on screen is drawn by math and actually meshes. Pure
SVG + trigonometry; `motion` optional. Aesthetic: technical drawing — warm paper cream,
ink hairlines, one accent (oxide red or blueprint blue), dimension ticks, small caps mono
annotations. Gears can be stylized (circle + trapezoid teeth) but rotation must follow true
ratios (ω ∝ 1/teeth, meshed gears counter-rotate, phase aligned so teeth interleave).

1. `clockwork-title` — "CLOCKWORK" set beside/around a large meshing gear pair that turns
   continuously (reduced-motion: static but posed mid-mesh). Subtitle: "machines drawn
   from math." One small dimension annotation, like a plate from a manual.
2. `clockwork-train` — A three-gear train playground: steppers change each gear's tooth
   count (8–48); the train re-derives geometry live; readouts show the ratio math and
   output RPM; direction arrows flip correctly. Crank speed slider.
3. `clockwork-linkage` — A four-bar linkage tracing its coupler curve like a spirograph;
   drag ground pivots or adjust bar lengths, watch the curve redraw; Grashof
   crank/rocker indicator. The trace persists and fades slowly.
4. `clockwork-escapement` — The heartbeat: a pendulum and escape wheel; each swing releases
   one tooth — tick. Adjustable pendulum length changes the period (T ≈ 2π√(L/g), scaled);
   a beats-per-minute readout and a subtle tick pulse. This is where time comes from.
5. `clockwork-epicycles` — Closer: Fourier epicycles — a chain of rotating circles whose
   tip draws a figure (e.g. a clean closed curve or the outline of a gear). A slider for
   how many circles; at 1 it's a wobble, at 30 it's the drawing. "Enough circles can draw
   anything."

### springs — "Spring Theory" (5 scenes)

How interfaces learn to move — a deck about motion, made of motion. This is the
`motion/react` showcase: springs, gestures, stagger, layout animation, all demonstrated on
the deck's own body. Aesthetic: playful product — deep ink background, electric gradient
accents (violet→cyan), big rounded geometry, confident sans type.

1. `springs-title` — "Spring Theory" where every element arrives via staggered springs;
   the hero is a grabbable ball on a rendered spring — drag it anywhere, release, and it
   snaps home with real overshoot (drag uses motion values; the spring coil is drawn as
   SVG and stretches with the ball).
2. `springs-race` — Tween vs. spring, side by side: the same panel slides across with
   `ease` vs a spring. Replay button; a "rude interruption" button re-targets mid-flight —
   the tween lurches, the spring absorbs it with continuous velocity. One line: motion
   should survive being interrupted.
3. `springs-tune` — The spring tuner: stiffness / damping / mass sliders drive a live
   element and plot its position-over-time response curve as SVG (computed from the same
   parameters); presets: Gentle, Snappy, Bouncy, Broken. The curve is the personality.
4. `springs-flock` — Choreography: a grid of ~24 tiles that ripples in waves from wherever
   you click (stagger by distance from the click point); controls for stagger spacing and
   spring feel. Motion directs attention: watch your own eye follow the wave.
5. `springs-layout` — Layout animation finale: a small board of cards you can shuffle,
   filter, and switch between list/grid — every reflow animated via layout animations
   (`motion` layout + AnimatePresence). Closing line: the browser is the timeline.

### spectra — "Spectra" (5 scenes, pure visual — added mid-slice by the operator)

No thesis, no data story: the deck exists to show how hard the browser can be pushed as a
paint surface. Each scene is one rendering medium at full tilt, with its own visual
identity; together they read as "the browser painted all of this." Every scene must
render a gorgeous still under reduced motion.

1. `spectra-aurora` — Layered animated CSS gradients (conic/radial, blur, mix-blend-mode)
   drifting like slow weather; pointer position tilts and warms the field. No canvas —
   this one is pure CSS doing the impossible.
2. `spectra-flow` — Canvas 2D flow field: thousands of particles advected by curl noise
   with additive trails; the pointer stirs the field; the palette drifts slowly. Particle
   count capped and adaptive; trails fade via translucent fills.
3. `spectra-rosette` — Generative SVG guilloché: a parametric rosette engine (nested
   epitrochoids / harmonograph curves) rendering ultra-fine banknote-style linework; a
   seed shuffle and one or two parameter sliders make each press a new engraving.
4. `spectra-plasma` — A WebGL fragment shader (inline GLSL, no libraries): vivid plasma /
   metaball blob with palette cycling. Detect WebGL failure and fall back to a canvas 2D
   approximation so the scene never renders blank.
5. `spectra-type` — CSS-only 3D finale: floating glass panes with pointer parallax and
   backdrop-filter refraction over a gradient backdrop, framing a single line of giant
   type: "The browser painted all of this." No images, no fonts, no canvas.

deck.meta.json: id "spectra", title "Spectra", description "Pure visual play: five ways
the browser paints.", tags ["visual", "generative", "art"].

Reserved search terms — `searchText` in this deck must NOT contain "starfield",
"Great Dying", or "instrument" (App.test.tsx asserts exact result counts on those).

### payload — "Payload" (4 scenes, asset-bundling experiment — added mid-slice by the operator)

A meta-deck that answers the roadmap's open asset question by carrying real binary cargo:
what non-code assets can ride inside the exported single-file artifact, and at what cost?
Mechanism under test: Vite inlines imported assets as base64 data URIs when
`build.assetsInlineLimit` covers them, so deck builds raise that limit to effectively-
infinite (orchestrator change in `src/build/exportConfig.ts`). Assets are generated
deterministically by `scripts/generate-payload-assets.mjs` (zero-dep: hand-rolled PNG
encoder over node:zlib, synthesized WAV) and committed under `decks/payload/assets/` —
no licensing, no network. Aesthetic: freight manifest / customs form — stencil type,
manila paper, rubber-stamp accents.

1. `payload-manifest` — Title: the deck introduces itself as a shipping container; a
   manifest table lists every bundled asset with its true byte weight measured at runtime
   from the imported data URI.
2. `payload-plates` — The bundled PNG plates in a small gallery with a slow Ken Burns
   drift and a lightbox; proof that raster images render from inside the file.
3. `payload-chime` — The bundled WAV: play button, plus the waveform drawn from the
   actually-decoded samples (Web Audio decodes the same data URI it plays) — proof the
   asset round-trips as data, not just as a src.
4. `payload-ledger` — The weight budget: a bar ledger of asset bytes vs. code bytes,
   computed live from the imports; closing note on what one file can carry, and that video
   is the same mechanism but a budget question (deferred, per roadmap).

deck.meta.json: id "payload", title "Payload", description "A deck that ships its own
cargo: images and sound bundled into the single-file artifact.", tags
["assets", "export", "meta"]. Reserved search terms as for spectra: searchText must not
contain "starfield", "Great Dying", or "instrument".

Experiment to score at weave: does the data-URI inline path make binary assets a
first-class deck ingredient (evidence: exported payload artifact is one file, zero
subresource requests, images visible, audio decodable) without bloating non-deck builds?

## Retirement of `demo` (orchestrator)

Delete `decks/demo/` and `src/decks/demo.test.ts`. Rewire `FALLBACK_DECK_ID`
(`src/decks/registry.ts`) and `FALLBACK_DECK` (`src/build/exportConfig.ts` + test) and the
`scripts/export-deck.mjs` default to `deep-time`. Rewrite `App.test.tsx` expectations
(default-deck title/ids/positions, route-reorder ids, slide counts) against `deep-time`.
Docs sweep: roadmap's "demo deck `definitions.map(...)` sugar" reference.
