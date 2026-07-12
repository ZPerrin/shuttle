---
kind: spec
status: hardened
updated: 2026-07-11
---
# Single-file deck export design

## Goal

`npm run export <deck>` should produce an artifact a recipient can open by
double-clicking — no web server, no install. Today the export emits a
multi-file Vite bundle whose `<script type="module" src="...">` the browser
refuses to fetch from `file://` (module scripts are subject to CORS and a
`file://` page has an opaque origin), and the artifact boots the full
workbench: canvas, chrome, palette, search — authoring surfaces a viewer
should never see.

Two decisions anchor the design, per operator direction:

- **Single-file always.** Every deck export is one self-contained
  `dist/decks/<deck>/index.html` with JS and CSS inlined. The `--inline`
  flag and its `SHUTTLE_INLINE` plumbing disappear — the multi-file deck
  bundle has no consumer. (The workbench build, `npm run build` with no
  deck, is untouched.)
- **The artifact is the presentation, not the workbench.** A deck export
  boots directly into the fullscreen stage flow at the first route stop.
  Navigation is keyboard plus minimal fading controls. No canvas, no
  editing surface, no global stage.

This is the export slice that consumes what
[2026-07-11-deck-write-back-design.md](2026-07-11-deck-write-back-design.md)
persists: the registry already merges `decks/<id>/deck.layout.json` at
build time, so the artifact bakes in the operator's persisted route with no
new plumbing.

## Build pipeline

- `scripts/export-deck.mjs` keeps its shape — resolve the deck id, set
  `SHUTTLE_DECK`, spawn `vite build` — minus the `--inline` parsing. It
  gains one guard: if `decks/<deck>/deck.meta.json` does not exist, fail
  fast with a clear message instead of silently exporting the fallback
  deck.
- `vite.config.ts` adds `vite-plugin-singlefile` (new dev dependency) to
  the plugin list only when `SHUTTLE_DECK` is set. Its recommended build
  config inlines the module script and CSS into `index.html`, removes
  `modulepreload` links, forces single-chunk output, and raises
  `assetsInlineLimit` so any future images ride along as data URIs. Video
  remains explicitly out of scope.
- `deckBuildOptions` in `src/build/exportConfig.ts` keeps computing `base`,
  `outDir`, and the deck defines; it additionally reports whether this is a
  deck build so the config can gate the plugin without re-reading env vars.

## Presentation shell

`src/main.tsx` branches on the `__SHUTTLE_DECK__` define: a deck build
renders `<PresentationApp />`, anything else renders `<App />` as today.
The define is a build-time literal, so the branch constant-folds and the
workbench tree — canvas, chrome, palette, search, write-back client —
tree-shakes out of the artifact entirely.

`PresentationApp` (new, `src/present/PresentationApp.tsx`) is deliberately
small:

- **Stops** — `deck.route` filtered to scene ids that exist in the deck.
  An empty or fully-filtered route falls back to authored scene order so a
  shared deck never renders blank.
- **Boot** — the first stop, rendered fullscreen through the existing
  `PresentationStage`, so exported scenes look exactly like the
  workbench's staged view and all in-scene HTML/JS interactivity works
  unchanged. `document.title` becomes the deck title.
- **Keyboard** — ArrowRight / Space / PageDown advance; ArrowLeft /
  Shift+Space / PageUp rewind; Home / End jump to the ends. Navigation
  clamps at both ends — no wraparound restart mid-talk. Key events whose
  target is editable or interactive (input, textarea, select,
  contenteditable, button, role="button") inside the scene stage are
  ignored, so in-scene content yields while the shell's own controls
  never trap the keys.
- **Controls** — a minimal overlay: prev/next affordances and a `3 / 9`
  readout. Visible on load, on pointer movement, and on key navigation,
  fading after ~2.5 s idle (a `data-idle` attribute driven by a timer;
  CSS owns the transition). Buttons dispatch the same navigation as the
  keys.
- **Resume** — the current stop syncs to `location.hash`
  (`#stop-<scene-id>`) via `history.replaceState`, which works on
  `file://`. A recognized hash at boot restores that stop; anything else
  means the first stop.

Styling lives in the existing global stylesheet alongside the
`presentation-stage` rules, namespaced under a `presentation-shell` class.

## Error handling

- Unknown deck id fails the export at the script, before Vite runs.
- Empty route falls back to authored scene order (above).
- The artifact itself has no network, no filesystem, and no persistence —
  there is nothing else to fail.

## Module boundaries

- `scripts/export-deck.mjs` — CLI: deck resolution, existence guard, env,
  spawn. No bundler knowledge beyond invoking `vite build`.
- `src/build/exportConfig.ts` — pure build-options computation; reports
  deck-build-ness. No I/O.
- `vite.config.ts` — wires the single-file plugin for deck builds.
- `src/present/PresentationApp.tsx` — the entire artifact shell: stop
  state, keyboard, controls, hash sync. Consumes `getDeck` and
  `PresentationStage`; knows nothing of canvas, viewport, or frames.
- `src/main.tsx` — the build-time branch between the two shells.

## Testing

TDD; gate `npx tsc -b && npm test` from the worktree root:

- `PresentationApp.test.tsx` — boots at the first route stop; renders only
  the stage (no workbench chrome roles); each key binding advances,
  rewinds, or jumps; clamps at both ends; ignores keys from editable
  targets; readout shows `n / total`; controls gain the idle attribute
  after the fade timer (fake timers); a recognized hash restores its stop;
  empty route falls back to scene order.
- `exportConfig.test.ts` — deck builds report deck-build-ness; the
  workbench build does not.
- Browser evidence per AGENTS.md once implemented: export the demo deck,
  open `dist/decks/demo/index.html` via `file://` in the browser pane, and
  verify chrome-free boot at the first stop, key and control navigation,
  and an interactive scene responding to input.

## Out of scope

- Video assets in the artifact (open question from the roadmap; no deck
  uses any today).
- Presenter conveniences beyond navigation: speaker notes, timers,
  overview/grid modes.
- Hosted-viewer concerns (caching granularity, multi-file bundles) — a
  future slice can resurrect a multi-file flavor if hosting ever wants it.
- Any change to the workbench build or the dev-server write-back loop.
