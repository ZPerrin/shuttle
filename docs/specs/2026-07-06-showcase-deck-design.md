---
kind: spec
status: living
updated: 2026-07-07
---
# Showcase deck design

## Goal

Build the `demo` deck — the single deck that ships with the repo — whose job is to
justify the substrate: to show what a browser-native presentation buys us over a static
slide tool. The deck is an argument, not a widget reel. Each scene dramatizes exactly one
irreducible advantage of building presentations on live HTML/JS.

This validates the charter bet — that a scene can use "the full expressiveness of the
web" — with concrete, viewable evidence on the existing canvas + stage surface.

The deck-folder convention, loader, and export this deck lives in are owned by the
deck-packaging slice (`2026-07-06-deck-packaging-design.md`). That slice removes the
earlier prototype and seeds `decks/demo/` with a minimal title scene; this slice expands
`decks/demo/` into the five scenes below. Packaging is built first; this deck second.

## The argument

A web substrate gives a presentation four things a slide cannot:

1. **A slide is a picture; a web page is a program.** It can compute live in front of the room.
2. **Data can be explored, not just shown.** Answer the question asked in the room instead of flipping to a backup slide.
3. **A scene can contain real software**, not a screenshot of it.
4. **Motion and atmosphere are native**, and can carry meaning rather than decorate.

## Deck `demo`: "The slide is a program"

Five scenes, one per advantage plus a framing title. All dependency-free — SVG,
Canvas 2D, CSS, and the Web Animations API only — honoring the charter's platform-first
principle ("prefer platform primitives before libraries"). If it lands with no
libraries, the bet holds. The deck's `deck.meta.json` carries
`{ "id": "demo", "title": "The slide is a program", … }`.

| # | Scene id | Name | What a slide can't do | Advantage |
|---|----------|------|-----------------------|-----------|
| 0 | `demo-thesis` | Thesis title | A cover that's alive: a subtle pointer-reactive typographic/motion flourish, so the title itself proves the point | frame |
| 1 | `demo-model` | Compounding | Drag rate / horizon / starting-value sliders; a line chart and a big headline number recompute continuously | live compute |
| 2 | `demo-data` | Explorable data | Toggle series on/off, hover for tooltips, animate between two framings (e.g. cohorts) | explorable data |
| 3 | `demo-tokens` | Token playground | Drag hue / radius / spacing; a miniature UI (cards, buttons) restyles instantly. On-brand — tokens are Shuttle's source of truth | embedded tool |
| 4 | `demo-field` | Field | An ambient particle / flow field that reacts to the pointer, respecting `prefers-reduced-motion` | native motion |

### Scene detail

- **Thesis title** — Large type stating the thesis. A lightweight pointer-reactive
  effect (e.g. characters or a gradient that leans toward the cursor) done in CSS +
  a small pointer handler. Must degrade to fully static under reduced motion.
- **Compounding** — Inputs: monthly growth rate, starting value, horizon (months).
  Pure-function model computes a series; an SVG line chart and a formatted headline
  number update on every input event. No async, no persistence — deterministic math so
  the scene is trivially testable.
- **Explorable data** — A small fixed multi-series dataset (2–3 series, e.g. cohorts).
  Interactions: per-series toggle, hover tooltip keyed to nearest point, and a switch
  between two framings that animates the path/points via WAAPI or CSS transition.
  `aria-live` on the readout; keyboard-reachable controls.
- **Token playground** — Sliders for hue, corner radius, and spacing feed CSS custom
  properties scoped to a preview subtree. A miniature UI (a card, a couple of buttons,
  a chip) restyles live. Demonstrates a scene hosting a real tool and reuses the
  project's token discipline.
- **Field** — A `<canvas>` with a requestAnimationFrame loop drawing a particle or flow
  field that eases toward the pointer. Loop is paused/disabled and the frame rendered
  once (or as a static gradient) when `prefers-reduced-motion: reduce` is set. Cleans up
  its RAF on unmount.

## Architecture

Lowest-surface approach: **each showcase scene is a `custom`-kind scene whose `content`
is a rich interactive component.** This requires **no changes** to the `SceneKind`
union, the scene registry, or the renderers — the existing canvas preview, fullscreen
stage, route, and URL-addressing plumbing carry these scenes unchanged.

Rationale for not adding new `SceneKind`s (`simulation`, `tool`, …): the charter says
extract framework surfaces *after* repeated use proves the need. These are not yet
proven reusable categories; `custom` is the intended open surface for exactly this.

The `demo` deck is authored as a deck folder under the convention defined in
`2026-07-06-deck-packaging-design.md` (the deck-packaging slice). That slice, not this
one, owns discovery, active-deck selection, and export; this spec owns the scenes. It
expands the minimal `decks/demo/` skeleton the packaging slice creates.

Files:

- `decks/demo/scenes/` — one focused component per scene: `ThesisTitle.tsx`,
  `CompoundingModel.tsx`, `ExplorableData.tsx`, `TokenPlayground.tsx`,
  `GenerativeField.tsx`. Each is a self-contained unit: what it does, how it is used
  (rendered as a scene's `content`), and what it depends on (props/tokens) are all
  legible without reading internals.
- `decks/demo/index.ts` — exports the deck **content** (`scenes`, `cameraTargets`,
  `route`); descriptive metadata lives in `decks/demo/deck.meta.json`. Scenes are
  `custom`-kind, `CANVAS_SLIDE_SIZE`-sized, laid out left-to-right along the canvas with
  per-scene camera targets, with each rich component supplied as the scene's `content`.
- The app discovers this deck via the packaging slice's glob loader; as the default deck
  it loads with no URL param. No `App.tsx` import swap is needed — deck selection is
  deck-driven, not import-bound.
- Scene styles are **co-located** per scene: each component imports its own
  `decks/demo/scenes/<name>.css` holding only `.demo-<scene>-*` rules. This diverged
  from an earlier "add everything to `src/styles/global.css`" plan so the five scenes
  could be authored in parallel without contending on one file; `global.css` keeps only
  the shared design tokens and a `.scene-custom` base rule. Both follow the existing
  `.scene-*` / `.data-viz-*` conventions.

Deck switching at runtime (a picker beyond URL selection) is owned by the packaging
slice's follow-ups and is out of scope here.

## Interaction and accessibility

- All interactive controls (sliders, toggles, buttons) are keyboard-reachable and
  labeled; readouts use `aria-live` where values change.
- Pointer handlers inside scenes call `stopPropagation` on `pointerdown`/`click` so
  canvas pan/zoom gestures do not fight scene interaction (matching the existing
  `data-viz-swap` / `annotation-scenario-button` pattern).
- Every animated scene respects `prefers-reduced-motion: reduce` with a static fallback.
- Scenes are responsive: the canvas preview renders them in the standard envelope; the
  fullscreen stage lets them breathe in the real viewport. Layout uses relative units
  and container-friendly sizing, not fixed canvas pixel positions.

## Testing

- **Model math** — unit-test the compounding pure function (known inputs → known series).
- **Explorable data** — test series toggle changes rendered output and tooltip readout.
- **Token playground** — test that moving a control updates the corresponding CSS custom
  property on the preview subtree.
- **Field** — test that the RAF loop is not started under reduced motion and that it is
  torn down on unmount (guard against leaks); no pixel assertions.
- **Deck shape** — test the `demo` deck has one camera target and route entry per scene
  and that every scene id is unique. (The deck-shape/catalog tests themselves are owned
  by the packaging slice; this slice ensures `demo`'s content satisfies them.)

## Out of scope

- Runtime deck switching / a deck picker UI.
- New `SceneKind`s or registry entries.
- Any new runtime dependency (Three.js, GSAP, chart libraries).
- Live/remote data sources — all data is fixed and local.
