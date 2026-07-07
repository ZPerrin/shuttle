---
kind: spec
status: hardened
updated: 2026-07-07
---
# Deck packaging design

## Goal

Give decks a durable home on the filesystem so they are easy to share, extend, and
load, without introducing a backend. This is a clean-slate formalization: the current
prototype — a single deck hard-imported into `App.tsx` (`workbenchStory`) plus
placeholder scene content — existed only to prove the concept. This slice removes it and
defines what a deck artifact actually is and how it loads.

The repo ships with exactly one deck, id `demo`, which is the default and the deck the
showcase spec (`2026-07-06-showcase-deck-design.md`) builds out. Authoring stays React
(scenes are components); this scaffolding organizes decks and adds a portable export
around that model.

## Scope

In scope: the deck-folder convention (including a JSON metadata sidecar), a glob-based
loader with a cheap catalog and a URL-selected active deck, removal of the prototype,
a `demo` reference deck folder, and a static export command.

Out of scope (deferred to their own slices): UI write-back of deck structure to disk
(File System Access API), a deck-picker UI beyond URL selection, and any REST/dev write
server. These are designed-for below but not built here.

## No server, by construction

- **Reading/serving decks** needs no server. `import.meta.glob` discovers deck folders at
  load time (with HMR); `vite dev` and a static `vite build` both serve the app with no
  custom backend.
- **The only thing the browser sandbox blocks** is writing decks back to arbitrary FS
  paths from the UI. That is the deferred write-back slice, and its intended mechanism is
  the File System Access API (no server) — not a REST service.

## Deck folder convention

Decks live in a top-level `decks/` directory, one folder per deck, so "all decks
described locally on the FS" is literal and browsable:

```
decks/
  demo/
    deck.meta.json    # authored descriptive metadata (pure data)
    index.ts          # deck content: scenes + cameraTargets + route (imports scene components)
    scenes/*.tsx      # rich scene components (custom scenes)
    assets/           # images/media referenced by scenes (optional)
```

Metadata and code are split so a deck is self-describing without executing its code:

- `deck.meta.json` — authored pure data, the catalog record and the single authority for
  descriptive fields:

  ```json
  { "id": "demo", "title": "The slide is a program", "description": "…", "tags": [] }
  ```

  `id` is authoritative here and must equal the folder name (validated at load).

- `index.ts` — exports the deck **content**: `{ scenes, cameraTargets, route }`. It
  imports its own scene components for `custom` scenes and references shared registry
  kinds by name for the rest. It does **not** restate `id`/`title` — those live in the
  JSON, so no field has two authorities and nothing can drift.

Types (`src/decks/types.ts`):

```ts
type DeckMeta = { id: string; title: string; description?: string; tags?: string[] };
type DeckContent = { scenes: SceneDefinition[]; cameraTargets: CameraTarget[]; route: string[] };
type Deck = DeckMeta & DeckContent;   // merged at load, keyed by folder
```

## Loader

`src/decks/registry.ts`:

- **Catalog (cheap, no scene code):**
  `import.meta.glob('/decks/*/deck.meta.json', { eager: true })` → `deckCatalog: DeckMeta[]`.
  This is the payoff of the sidecar: titles/descriptions are readable without importing
  any scene component, so a future picker can list decks without pulling their code.
- **Content:** `import.meta.glob('/decks/*/index.ts', { eager: true })` → merged with the
  catalog by folder into `Record<string, Deck>`. Eager keeps `App` synchronous, which is
  fine with one shipped deck. Switching content to lazy (`{ eager: false }`) so only the
  active deck's code loads is a mechanical change the sidecar already enables; deferred
  until multiple heavy decks exist.
- Exports `deckCatalog`, `getDeck(id): Deck | undefined`, and `DEFAULT_DECK_ID = 'demo'`.
- Validates at load that every deck id is unique, non-empty, equals its folder name, and
  that each `deck.meta.json` parses — throwing a clear error otherwise.

Dropping a folder into `decks/` registers it; no manual registration.

## App wiring

- `App.tsx` stops importing `workbenchStory`. It resolves the **active deck** from a
  `deck` URL query param (`?deck=demo`), falling back to `DEFAULT_DECK_ID` (`demo`), and
  seeds `scenes`, `cameraTargets`, `frames`, and `route` from that `Deck` exactly as it
  seeds from `workbenchStory` today. Deck id joins the existing URL-addressable context
  (scene, frame, layout, view mode, camera, scale).
- The module-scope `initialFrames` derivation (currently bound to `workbenchStory`) moves
  to be keyed off the active deck.
- A deck **picker UI** / command-palette entry is a natural follow-up and is out of
  scope; URL selection is enough here.

## Removing the prototype, standing up `demo`

- Delete the prototype **deck**: `src/story/workbenchStory.ts` and its test. Realign the
  two tests coupled to that deck's content — `src/App.test.tsx` (asserts the workbench
  scene ids) and `src/renderers/PresentationStage.test.tsx` (imports `workbenchStory`) —
  so the app is tested against an injected fixture deck / inline scene fixtures rather
  than a shipped deck's evolving content.
- Retain the scene-rendering substrate as dormant, deck-agnostic infrastructure:
  `SceneRenderer`, `DomSceneRenderer`, `SceneDefinition`, the full `SceneKind` union, the
  registry, and the primitive scene components + their styles. **Pruning the scene kinds
  the demo does not use is deferred to the showcase slice**, which will know the demo's
  exact kind usage. Keeping the union intact means `canvasModel.test.ts` (which uses
  `kind: "annotation"` fixtures) is unaffected by this slice.
- Create `decks/demo/` with its `deck.meta.json` and an `index.ts`. The `demo` deck's
  **scenes are authored in the showcase slice**; to keep the app loadable between the two
  slices, this slice seeds `decks/demo/` with a minimal `title` scene that the showcase
  slice expands. The two slices are therefore sequential: packaging first (convention,
  loader, export, prototype-deck removal, demo skeleton), showcase second (the five
  scenes, plus any kind pruning it earns).

## Static export

`npm run export -- <deck-id>` (defaulting to `demo`) produces a self-contained bundle:

- A Node script (`scripts/export-deck.mjs`) sets `SHUTTLE_DECK=<deck-id>` and runs
  `vite build` into `dist/decks/<deck-id>/`.
- `vite.config.ts` reads `SHUTTLE_DECK`. When set, it builds with `base: './'`
  (relative, host-agnostic asset paths) and a `define` (`__DEFAULT_DECK__`) so the built
  app boots straight into that deck with no URL param. The deck's authored
  `deck.meta.json` ships in the bundle, so the shared artifact is self-describing.
- The output folder (`index.html` + assets) runs on any static host, including
  `npm run preview`. This is the reliable share path.
- **Single-file upgrade (recommended, small):** an `--inline` flag adds
  `vite-plugin-singlefile` (build-time devDependency) to emit one self-contained `.html`,
  guaranteeing the "email it, double-click to open" experience. Justified because
  frictionless sharing is the point of this slice; without `--inline`, sharing still
  works via any static host.

Dev (`vite dev`) and test (`vitest`) behavior are unchanged — the `base`/`define`
overrides apply only when `SHUTTLE_DECK` is set for an export build.

## Sharing model (what a recipient needs)

- **View/present:** the exported bundle from `npm run export`. Self-contained
  html/js/css; recipient needs only a browser (single-file) or any static host (folder).
  Carries `deck.meta.json`, so it is self-describing. Read-only.
- **Extend/edit:** the source deck folder under `decks/`. Recipient drops it into their
  Shuttle checkout and it is discovered automatically. Editing scene internals needs the
  project because scenes are React components.

## Testing

- **Catalog** — the loader discovers `demo`'s `deck.meta.json`; the catalog is readable
  (title/description present) without importing scene code; ids are unique and equal
  folder names.
- **Deck shape** — `demo` has one camera target and one route entry per scene, with
  unique scene ids.
- **Active-deck resolution** — a `deck` URL param selects the matching deck; an
  unknown/absent param falls back to `DEFAULT_DECK_ID`.
- **Export config** — `vite.config` applies `base: './'` and the `__DEFAULT_DECK__`
  define when `SHUTTLE_DECK` is set, and leaves defaults otherwise. (No full build in the
  suite.)

## Resolved decisions

- **Default deck:** `demo`, which ships with the repo and is built out by the showcase
  slice. Replaces the prototype `workbench` entirely.
- **Metadata:** an authored `deck.meta.json` sidecar per deck is the source of truth for
  descriptive fields and the catalog, keeping metadata readable without executing scene
  code and self-describing inside shared bundles.
