---
kind: spec
status: living
updated: 2026-07-06
---
# Deck packaging design

## Goal

Give decks a durable home on the filesystem so they are easy to share, extend, and
load, without introducing a backend. Today there is one deck, hard-imported into
`App.tsx` as an in-memory module (`workbenchStory`). This slice turns "a deck" into a
first-class, encapsulated folder that the app discovers, and adds a static export that
produces a self-contained artifact you can zip and send.

Authoring stays React (scenes are components — the showcase scenes are unchanged). The
scaffolding organizes decks and adds a portable output around that authoring model.

## Scope

In scope: the deck-folder convention, a glob-based loader with a URL-selected active
deck, migration of the existing deck(s) into the convention, and a static export command.

Out of scope (deferred to their own slices): UI write-back of deck structure to disk
(File System Access API), a deck-picker UI beyond URL selection, and any REST/dev
write server. These are designed-for below but not built here.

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
  workbench/
    index.ts          # exports the Deck
    scenes/*.tsx      # rich scene components, when a deck has custom scenes
    assets/           # images/media referenced by scenes (optional)
  showcase/
    index.ts
    scenes/ThesisTitle.tsx, CompoundingModel.tsx, ExplorableData.tsx,
           TokenPlayground.tsx, GenerativeField.tsx
    assets/
```

Each `index.ts` exports one `Deck`:

```ts
type Deck = {
  id: string;              // stable, unique; matches folder name
  title: string;
  description?: string;
  scenes: SceneDefinition[];
  cameraTargets: CameraTarget[];
  route: string[];
};
```

The `Deck` type lives in `src/decks/types.ts` and supersedes the ad-hoc
`WorkbenchStory` type. A deck's `index.ts` imports its own scene components (for
`custom`-kind scenes) and references shared registry kinds by name for the rest. This is
the "metadata + wiring" per deck; it is human-authorable and type-checked.

## Loader

`src/decks/registry.ts`:

- `const modules = import.meta.glob('/decks/*/index.ts', { eager: true })` builds
  `decks: Record<string, Deck>` keyed by `deck.id`.
- Exports `deckList: Deck[]`, `getDeck(id): Deck | undefined`, and `DEFAULT_DECK_ID`.
- Validates at module load that every discovered deck has a unique, non-empty `id`
  matching its folder, and that `id`s do not collide (throw a clear error otherwise).

No server, no manual registration — dropping a folder into `decks/` registers it.

## App wiring

- `App.tsx` stops importing `workbenchStory`. It resolves the **active deck** from a
  `deck` URL query param (`?deck=showcase`), falling back to `DEFAULT_DECK_ID`
  (`workbench`). This reuses the existing URL-addressing bet; deck id joins scene, frame,
  layout, view mode, camera, and scale as addressable context.
- The active `Deck` seeds `scenes`, `cameraTargets`, `frames`, and `route` state exactly
  as `workbenchStory` does today. Where `App.tsx` currently derives `initialFrames` from
  `workbenchStory` at module scope, that derivation moves inside the component (or a
  helper keyed by the active deck) so it is deck-driven rather than import-bound.
- A deck **picker UI** and a command-palette entry to switch decks are natural follow-ups
  and are out of scope; URL selection is enough for this slice.

## Migration

- `src/story/workbenchStory.ts` → `decks/workbench/index.ts`, re-exported as a `Deck`
  (add `id`, `title`, optional `description`). Its scenes reference the existing registry
  kinds; no scene components move, because the workbench uses registry primitives, not
  custom components.
- The showcase deck (from `2026-07-06-showcase-deck-design.md`) is authored directly in
  `decks/showcase/` under this convention rather than in `src/scenes/showcase/`. That
  spec's Architecture section is amended to point here.
- Update imports/tests that referenced `workbenchStory` (`App.tsx`, story tests) to the
  new location and `Deck` shape.

## Static export

`npm run export -- <deck-id>` produces a self-contained, shareable bundle:

- A small Node script (`scripts/export-deck.mjs`) sets `SHUTTLE_DECK=<deck-id>` and runs
  `vite build` into `dist/decks/<deck-id>/`.
- `vite.config.ts` reads `SHUTTLE_DECK`. When set, it builds with `base: './'` (relative,
  host-agnostic asset paths) and a `define` (`__DEFAULT_DECK__`) so the built app boots
  straight into that deck with no URL param needed.
- The output folder (`index.html` + `assets/`) is the zip: it runs on any static host,
  including `npm run preview` or a one-line static server. This is the reliable share
  path.
- **Single-file upgrade (recommended, small):** an `--inline` flag adds
  `vite-plugin-singlefile` (build-time devDependency) to emit one self-contained
  `.html`. This guarantees the "email it, double-click to open" experience for
  non-technical recipients, since it removes the multi-file `file://` module-loading
  caveat. The dependency is justified because frictionless sharing is the point of this
  slice; without `--inline`, sharing still works via any static host.

Dev (`vite dev`) and test (`vitest`) behavior are unchanged — the `base`/`define`
overrides apply only when `SHUTTLE_DECK` is set for an export build.

## Sharing model (what a recipient needs)

Two tiers, both satisfied here:

- **View/present:** the exported bundle from `npm run export`. Self-contained
  html/js/css; recipient needs only a browser (single-file) or any static host (folder).
  Read-only.
- **Extend/edit:** the source deck folder under `decks/`. Recipient drops it into their
  Shuttle checkout and runs the app; it is discovered automatically. Editing scene
  internals needs the project because scenes are React components.

## Testing

- **Registry** — a test that the glob loader discovers the migrated decks, that ids are
  unique and match folder names, and that `getDeck`/`DEFAULT_DECK_ID` resolve.
- **Deck shape** — per-deck test (migrated from the existing story test) that each deck
  has one camera target and one route entry per scene and unique scene ids.
- **Active-deck resolution** — test that a `deck` URL param selects the matching deck and
  that an unknown/absent param falls back to `DEFAULT_DECK_ID`.
- **Export config** — a unit test that `vite.config` applies `base: './'` and the
  `__DEFAULT_DECK__` define when `SHUTTLE_DECK` is set, and leaves defaults otherwise.
  (No full build in the test suite.)

## Open questions

- Should the default deck stay `workbench`, or switch to `showcase` once it lands? Kept
  as `workbench` here to preserve current behavior; trivially changed via
  `DEFAULT_DECK_ID`.
- Do decks ever need a pure-JSON metadata sidecar (`deck.meta.json`) for external tooling,
  or is the typed `index.ts` sufficient? Deferred until an external consumer exists.
