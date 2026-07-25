---
kind: readme
status: living
updated: 2026-07-25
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
  content, `freight` ↔ cargo conventions (below). They are protected Shuttle-authored
  content: each carries `ownership.author = "shuttle"` and
  `ownership.deletion = "protected"` in `deck.meta.json`, and the shipped roster is
  explicit in `webapp/src/decks/ownership.ts`. The Create/CLI scaffold refuses slide
  appends into those decks until per-slide ownership exists, so UI-authored content is
  never stranded inside protected demo material.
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
- A diagram's drill-down can route to a slide from ANOTHER deck: bind it in the authoring
  surface (or `__shuttleDrawing.setBindings`) and nothing more — **the binding IS the
  declaration.** An author never writes an import or a splice for a borrowed slide;
  materialization is automatic. Deck builds scope by literal glob-rewrite (one deck per
  artifact, `webapp/src/build/deckScopePlugin.ts`), and only a direct ESM import survives
  that rewrite, so on the exporting deck's own scoped build, `deckScopePlugin.ts`'s
  `injectBorrowedSlides` reads the deck's own baked `deck.drawing.svg` `data-bound-slides`
  ids (the shipped binding carrier — artifacts never read the json sidecar), works out
  which ones aren't this deck's own, resolves each to its owning deck via a registry-wide
  census (`censusSlideOwners`, the same one the authoring-time existence check in
  `deckDrawingDevPlugin.ts` uses), and appends an import of that owning deck's own built
  `index.ts` plus a splice into this deck's `content.slides`/`content.viewportTargets` —
  by reference to the owning deck's own definition, never re-declared (`composeCanvasScene`
  throws on a slide id duplicated across decks). A borrowed slide sits off-route as an
  orphan; that's fine and intended. This transform is build-only (`apply: "build"`) and
  runs only on the deck actually being exported, so dev and vitest are untouched: there
  the registry composes every deck at once, each bound id is already live under its own
  deck, and a second copy would be the very duplicate-id collision the transform's
  scoping exists to avoid. A deck author's own `index.ts` carries no gate, no hand-picked
  import list, and no mention of any other deck at all — `decks/drawn-overview/index.ts`
  is the worked example (a bare diagram slide; nothing else).

  Borrowed cargo transcodes as it would in its owning deck's own artifact — a borrowed
  slide carries its owning deck's export settings, not the exporting deck's:
  `webapp/src/build/deckTranscodePlugin.ts` resolves each asset's transcode settings off
  `decks/<owner>/deck.export.json`, per asset, keyed by the deck folder the asset actually
  lives under, not once for the whole build. So drawn-overview (no sidecar of its own)
  still ships freight's borrowed stills as WebP and its borrowed audio transcoded, exactly
  as freight's own export would. Absent sidecar is pass-through per deck, same as always
  — a borrowed asset whose OWNER carries no sidecar still ships as committed master bytes,
  even if the exporting deck has one of its own. The same plugin recognizes any deck's
  `assets/` dir, not only the one being exported, both for the pack-at-export swap and for
  the baked `masterBytes` weight readout a borrowed slide reads through
  `entry?.masterBytes` — so a borrowed slide's media never ships as unpacked master bytes
  and never silently loses its own self-reported weight either. Residual limit: the single
  top-level `settings` value baked into the artifact (read by a deck's own settings-display
  UI, e.g. freight's `DoctrineSlide`) is always the *exporting* deck's own settings
  (pass-through if it has none) — it does not vary per borrowed asset. Only the per-asset
  packing and the per-asset `masterBytes` entry follow the owning deck; a slide that wants
  to *display* packing settings textually, if ever borrowed cross-deck, would show the
  exporting deck's settings rather than its own.

  A binding naming a slide id that resolves nowhere fails loudly at both ends, never a
  silent dead link: the authoring-time drawing endpoint (`webapp/src/build/deckDrawingDevPlugin.ts`)
  and the export build's `validateDeckDrawingBindings` (`webapp/src/build/deckScopePlugin.ts`)
  now ask the identical question — does the id resolve to a real slide *anywhere* in
  `decks/`? — against the same registry-wide census, so a binding that passes authoring-time
  is guaranteed to be one `injectBorrowedSlides` can actually materialize at export time.
  Each per-deck census is still the same text-level `id: "literal"` scan as before (not a
  real module resolution), so it keeps its old residual slack, all in the direction of
  *loosening*, never hiding a dead link: any `id: "literal"` reachable from a deck's own
  `index.ts` counts, including a non-slide one (a DOM id, say) indistinguishable from a
  slide id by this scan; a binding referenced anywhere outside a bare unassigned call
  statement counts as materializing (relevant to a deck's own hand-authored imports, if
  any remain) even if what it's assigned to has nothing to do with slide content; a
  multi-name import is followed whole once any one of its names is referenced; and a
  re-export (`export { x } from`, `export * from`) is never followed, since it binds no
  local name the importing file's own expressions could reference.
- Exported artifacts parse their `#stop-<slide>` address at boot only, and a hash-only
  change never reloads — follow it with `location.reload()` when driving one.
- The stamp IS the registration: creating through the kit lands `deck.meta.json`,
  `index.ts`, and a colocated `deck.shape.test.ts` together in one green step. New
  decks are stamped as `ownership.author = "user"` /
  `ownership.deletion = "allowed"`, which is the deletion endpoint's durable
  permission bit; missing or malformed ownership fails closed as protected. Corpus-count
  assertions (search totals, the registry id list in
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
