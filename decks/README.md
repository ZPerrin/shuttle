---
kind: readme
status: living
updated: 2026-07-24
---
# Decks

Each `decks/<id>/` is a shareable deck: a `deck.meta.json` sidecar (its `id` must equal
the folder name), an `index.ts` default-exporting `DeckContent`, and a `slides/` folder of
components, styles, and tested plain-`.ts` logic modules. UI reorders persist to a
gitignored `deck.layout.json` written back through the dev server — never author one.

The shipped decks are the product's own argument, each from a different angle:
`clockwork` (SVG kinematics drawn from math, the default deck), `spectra` (pure visual
play), `the-lab` (the visual-material testbed), `freight` (how a deck ships: embedded
media exported as one compressed HTML file, sizes measured live), and `facet` (linked
model analytics across experiment, threshold, and operational-slice views).

## Authoring conventions

- Creation starts at the Create surface (`N` — hovering a deck stamps a new slide into
  it, empty canvas stamps a new deck) or `npm run new -- deck "<name>"` /
  `npm run new -- slide <deck-id> "<name>"` (`[--template blank|test-bench|diagram]
  [--brief "..."]`, from `webapp/`) — both mouths stamp
  through the same scaffold kit (`webapp/src/scaffold/planScaffold.ts`), so the agentic
  and operator flows are one code path. Persistence is immediate: a stamp writes
  authored truth to disk at once, there is no draft state, and git is the durability
  boundary.
- The shipped decks double as the three templates' demos: `the-lab` ↔ test bench,
  `drawn-overview` ↔ diagram, `clockwork` / `spectra` / `facet` ↔ blank-style bespoke
  content, `freight` ↔ cargo conventions (below). They are reference, not machinery:
  stamps draw only on `webapp/src` (the frames and the kit's own strings), so every
  demo deck is safely deletable — the only fallout is a one-line edit each to the two
  authored rosters that name them (`CANVAS_DECK_ORDER` in `webapp/src/decks/registry.ts`
  and the anchored-deck list in `webapp/src/scaffold/anchoredDecks.test.ts`).
- A deck opts into scaffolded slide appends by carrying three stamp anchors —
  `// shuttle:scaffold-imports` and `// shuttle:scaffold-slides` in `index.ts`,
  `// shuttle:scaffold-ids` in `deck.shape.test.ts` (`webapp/src/scaffold/anchors.ts`).
  `clockwork`, `spectra`, `freight`, `the-lab`, and `facet` carry them; `drawn-overview`
  deliberately does not — its hand-placed array has no append point — and the endpoint
  answers 409 for a slide stamped into it.
- Fill in a stamped blank: `grep -rl "webapp/src/slides/BlankSlide" decks/*/slides/` finds
  every unfilled slide — grep the primitive's import path, not the bare `BlankSlide` name,
  because a deck stamped with the default blank slug exports a component *named*
  `BlankSlide` that keeps matching after it's filled. Author each hit against its
  embedded brief, delete the import, and tighten the derived `searchText` to match the
  real content.
- Reach for `rowDeckContent(definitions)` (`src/decks/rowDeckContent.ts`) before writing a
  deck's positioning/targets/route coda by hand: give it slides in narrative order (id,
  `searchText`, `content`), and it row-places any slide missing `x`/`y`/`width`/`height`
  (canonical 960×540, `index * (width + DECK_ROW_GAP)`, y 0), then derives one centered
  scale-1 viewport target and one route entry per slide. Supply the positional fields
  yourself for a hand-placed slide (as `drawn-overview`'s diagram + detail plates do) and
  it places those verbatim instead. `clockwork`, `freight`, `spectra`, `the-lab`,
  `facet`, and `drawn-overview` all build their `DeckContent` this way.
- Slides are 960×540 (`CANVAS_SLIDE_SIZE`); arrange as a row (`index * (width +
  DECK_ROW_GAP)`) or a small constellation. Slide-route order is narrative order; one viewport
  target per slide, centered, scale 1. Ids are readable slugs, `<deck>-<slug>`, and every
  slide sets `searchText` for search.
- A slide renders in both scenes: as a padded card in the canvas scene and full-viewport
  in the presentation scene (`.presentation-scene-surface`). Author the content root at
  `width/height: 100%; overflow: hidden` with its own background, and keep internal
  layout fluid (clamp, %, flex/grid) so both read as intentional. The card and the
  presentation window never share an aspect ratio, and `vw`/`vh`/`vmin` read the window
  in both scenes — so a viewport-unit size is constant-pixel in the card and only
  coincidentally right in fullscreen. Give the content root `container-type` and size
  with container query units (`cqw`/`cqh`) instead; converge on `cqh` for font sizes and
  other height-scaled measures the way `facet` does. `src/styles/deckCss.test.ts` guards
  this: it fails on any `vw`/`vh`/`vmin`/`vmax` found in a deck's `slides/*.css`.
- Scope all CSS under deck-prefixed class names or `[data-slide-id^="<deck>-"]`; never
  restyle `.slide`, `.presentation-scene`, or global tokens.
- Treat a deck rename as one identifier retirement: search the old id first, then move
  the folder/meta id, slide ids, content-shape tests, registry expectations, and CSS
  namespace together before running the full gate.
- Interactive controls must not fight canvas gestures: stop propagation on pointerdown
  and click (each deck keeps a small `slides/interaction.ts`); draggables capture the
  pointer. Pointer-tracking surfaces track without capturing.
- Respect `prefers-reduced-motion` with a designed still or manual step, not a blank. At
  most one rAF loop per slide, paused on `document.hidden`, cleaned up on unmount. A
  WebGL slide must mint a fresh canvas per effect run — cleanup's `loseContext()` plus
  StrictMode's dev re-run otherwise revives a permanently dead context — and a canvas
  that owns a GL context can never provide the 2d fallback.
- No external assets or network calls: the exported artifact is one self-contained file.
  Binary cargo (images, audio, video) is imported like a module and inlined as a data URI
  by deck builds (`assetsInlineLimit`); consume asset URLs through `fetch`/element `src` so
  dev http URLs and exported data URIs behave identically. Regenerable cargo documents its
  provenance in `decks/freight/assets/README.md` (the generator script plus an ffmpeg
  line for the reel master).
- Masters are the authored truth: decks commit high-quality cargo (PNG, WAV, a clean
  H.264 master) and the authoring tool always shows it. Packing happens at export,
  governed by the committed `deck.export.json` sidecar (per-kind codec and quality);
  the build swaps masters for packed bytes before inlining and never transcodes
  outside a deck export. Absent
  sidecar means the committed bytes ship unchanged. Base64 inlining still ships every
  packed byte at 4/3 weight — budget against packed size × 1.33. Keep committed
  masters within a few MB per deck. The `freight` deck demonstrates the pipeline.
- Exported artifacts parse their `#stop-<slide>` address at boot only, and a hash-only
  change never reloads — follow it with `location.reload()` when driving one.
- The stamp IS the registration: creating through the kit lands `deck.meta.json`,
  `index.ts`, and a colocated `deck.shape.test.ts` together in one green step, and
  corpus-count assertions (search totals, the registry id list in
  `src/decks/registry.test.ts`) derive from the registry — a new deck touches only its
  own `decks/<id>/` folder. Hand-rolling a deck instead of stamping it carries the old
  warning forward: land a valid `deck.meta.json` plus a minimal `index.ts` (real slide
  ids, placeholder content) and run the full gate before slide authoring — the
  registry's glob is eager, so a half-written folder breaks every registry-dependent
  suite.
- Tests: a content-shape test colocated at `decks/<id>/deck.shape.test.ts` calling
  `expectCanonicalDeckShape` (`../../webapp/src/decks/deckShapeAssertions.ts`) — ids in
  order, slide sizing, one viewport target and route entry per slide, unique ids, live
  content and search text (pass `{ row: false }` for a hand-placed deck like
  `drawn-overview`) — plus unit tests on extracted logic modules. jsdom has no real
  rAF, canvas, or WebGL — don't mount heavy slides.
