---
kind: readme
status: living
updated: 2026-07-18
---
# Decks

Each `decks/<id>/` is a shareable deck: a `deck.meta.json` sidecar (its `id` must equal
the folder name), an `index.ts` default-exporting `DeckContent`, and a `slides/` folder of
components, styles, and tested plain-`.ts` logic modules. UI reorders persist to a
gitignored `deck.layout.json` written back through the dev server — never author one.

The shipped decks are the product's own argument, each from a different angle:
`deep-time` (narrative data story, the default deck), `clockwork` (SVG kinematics drawn
from math), `springs` (motion/react on its own body), `spectra` (pure visual play),
`instrument` (playable rooms), `service-overview` (a zoomable whiteboard map with
light/dark themes and clickable evidence carousels), and `freight` (the packaging deck:
image, audio, and video cargo riding the artifact as content, the compression doctrine
posted, every crate weighed live off its shipped bytes).

## Authoring conventions

- Slides are 960×540 (`CANVAS_SLIDE_SIZE`); arrange as a row (`index * (width +
  DECK_ROW_GAP)`) or a small constellation. Slide-route order is narrative order; one viewport
  target per slide, centered, scale 1. Ids are readable slugs, `<deck>-<slug>`, and every
  slide sets `searchText` for search.
- A slide renders in both scenes: as a padded card in the canvas scene and full-viewport
  in the presentation scene (`.presentation-scene-surface`). Author the content root at
  `width/height: 100%; overflow: hidden` with its own background, and keep internal
  layout fluid (clamp, %, flex/grid) so both read as intentional.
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
  provenance: `decks/freight/assets/` via the bench recipe in its README
  (`scripts/generate-freight-assets.mjs` masters plus ffmpeg/cwebp commands).
- Packaging never compresses: inlining is the build's only transform, and it ships every
  committed byte as-is at 4/3 weight (base64), so budget against encoded size × 1.33.
  Compression is a bench habit, applied by hand before the commit — WebP (~q80; lossless
  only for flat art) for images, AAC-LC `.m4a` (64–128 kbps) for sound, H.264 MP4
  (CRF 24–28, slide-scale frames, muted loops) for video. Raw masters stay out of the
  repo; committed originals are legitimate only as deliberate exhibits (freight's scale
  pairs). VP9/AV1/Opus are opt-in once a deck's audience is known to carry the decoders.
  The `freight` deck is the packaging deck: it posts this doctrine, carries every cargo
  kind as content, and demonstrates the posture by being exported.
- Exported artifacts parse their `#stop-<slide>` address at boot only, and a hash-only
  change never reloads — follow it with `location.reload()` when driving one.
- Register before you author: land a valid `deck.meta.json` plus a minimal `index.ts`
  (real slide ids, placeholder content) and run the full gate before slide authoring —
  the registry's glob is eager, so a half-written folder breaks every registry-dependent
  suite. Corpus-count assertions (search totals, deck row positions in `App.test.tsx`,
  the registry id list) move in the same change.
- Tests: a content-shape test in `src/decks/<id>.test.ts` (ids in order, slide sizing,
  one viewport target and route entry per slide, unique ids) plus unit tests on extracted
  logic modules. jsdom has no real rAF, canvas, or WebGL — don't mount heavy slides.
