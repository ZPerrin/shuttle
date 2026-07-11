---
kind: spec
status: hardened
updated: 2026-07-11
---
# Deck write-back design

## Goal

Deck edits made in the app — route reorder, orphaning, splice-back, `[` / `]`
— currently live only in React state and evaporate on reload. This slice
persists them into the deck folder, so the deck folder remains the single
shareable artifact and the app remains a compositional viewer over `decks/`.

Three decisions anchor the design, per operator direction:

- **The deck folder is the artifact; the composition is algorithmic.** No
  stage-level persistence file. The global stage keeps deriving its
  arrangement and concatenated route from whatever `decks/` contains.
- **Authored `index.ts` stays a program.** UI edits land in a UI-owned
  sidecar that the loader merges over authored structure; deleting the
  sidecar reverts the deck to its authored layout.
- **The dev server is the workbench, and it owns the disk.** Persistence is
  automatic whenever the app is served by the Shuttle dev server: no connect
  step, no permission prompt, no browser gate. A first revision used the
  File System Access API (picker, per-session grant, Chromium-only); the
  operator superseded it the same day — that ceremony belongs to hosted
  viewers, not to a local workbench whose server already owns the files.

This is the write-back slice deferred by
[2026-07-08-chain-graph-orphaning-design.md](2026-07-08-chain-graph-orphaning-design.md).
The follow-on slice (single-file `--inline` export booting into stage view)
consumes what this one persists.

## The sidecar

`decks/<id>/deck.layout.json`, written only by the app (via the dev server):

```json
{
  "version": 1,
  "route": ["demo-thesis", "demo-data", "demo-model"],
  "scenes": { "demo-field": { "x": 4800, "y": 320 } }
}
```

- `route` — scene ids, full order and membership. A scene absent from
  `route` but present in the deck is an orphan (framed, off the chain).
- `scenes` — optional per-scene deck-local position overrides. **Read-side
  only in v1**: the merge honors them (useful for hand edits), but the app
  has no runtime single-deck authoring view yet, so it writes only `route`.
  The key reserves schema room for a future deck-local editing context.
- `version` — unknown versions are ignored with a console warning; the deck
  loads as authored.

The sidecar stays in the deck's authoring vocabulary (scene ids, deck-local
coordinates), never in app-session vocabulary (frame ids, workbench
coordinates).

## Merge semantics

`buildDecks()` in `src/decks/registry.ts` takes a third eager glob for
`decks/*/deck.layout.json` and merges each sidecar over its authored deck:

- `route`: replaces the authored route after filtering to scene ids that
  exist in the deck (stale ids from deleted scenes drop silently).
- `scenes`: per-id `x`/`y` override onto the authored scene definitions.
- Malformed shape or wrong version: warn and fall back to authored values.

Merging happens once at registry build, so every consumer — global stage,
single-deck view, export — sees the persisted structure with no further
special cases.

## What persists from where

The app's route is frame ids derived from the deck's scene-id route at load,
and global-stage positions are derived by the deck arranger. Write-back maps
edits back into deck vocabulary by context:

| Edit context | Route (order + membership) | Scene positions |
|---|---|---|
| Global stage (the app today) | Persisted: the composed frame route maps to scene ids, filtered per deck | Not persisted — arrangement is algorithmic here |
| Future deck-local authoring view | Persisted, same mapping | Would persist via the reserved `scenes` key |

- Cross-deck route interleavings on the global stage are session-local
  composition, not deck structure; each deck persists only its own scenes'
  relative order.
- Frame ids map to their scene ids. A scene with multiple route stops (extra
  frames appended during a session) collapses to its first stop — accepted
  v1 limitation; the sidecar vocabulary has no frame concept.
- Orphan drop positions on the global stage are ephemeral; orphan-ness
  itself persists via route membership.

## Write path: the dev-server endpoint

A dev-only Vite plugin (`src/build/deckLayoutDevPlugin.ts`, registered in
`vite.config.ts`, `apply: "serve"`) owns all disk contact:

- **Endpoint** — `GET /__shuttle/deck-layout` answers `{ "enabled": true }`
  as the capability probe; `POST /__shuttle/deck-layout` with
  `{ deckId, layout }` writes `decks/<deckId>/deck.layout.json`
  (pretty-printed, trailing newline).
- **Validation** — `deckId` must match `^[a-z0-9][a-z0-9-]*$` (no path
  traversal) and resolve to an existing `decks/<id>/deck.meta.json`; the
  layout body must be shape-valid (`version: 1`, string-array `route`).
  Anything else is rejected; the server never scaffolds deck folders.
- **Auto-connect** — the app probes the endpoint once at boot
  (`initWriteBack()`); present means persistence is `on` from the first
  frame, in every browser. Absent (static build, `vite preview`, hosted
  viewer) means the app is view-only and behaves exactly as before
  write-back existed.
- **Client transport** — `src/persistence/deckWriteBack.ts` keeps the same
  queueing semantics in front of `fetch`: `persistDeckLayout(deckId,
  layout)` debounces ~500 ms per deck, serializes flushes on one promise
  chain, guards against dropping a layout queued during an in-flight write,
  and retries failed writes on the next commit.
- **Trigger** — every route commit in `App` (`applyRouteFrameOrder`,
  `applyDeckOrder`, `orphanScene`, `insertScene`, `removeRouteStop`,
  `appendCurrentFrameToRoute`) fans into one `syncDeckLayouts`, which
  serializes each deck and hands changed layouts to the writer. A baseline
  captured at probe time means unedited decks never gain sidecar files.
- **Serialization** — the pure `serializeDeckLayout({ deck, frames,
  routeFrameIds })` computes the sidecar object; the transport only moves
  bytes.

## Dev-server behavior

Two cooperating rules keep the loop live without reload storms:

- `server.watch.ignored: ["**/deck.layout.json"]` — the app's own writes
  never trigger a dev reload mid-session.
- After each write the plugin quietly invalidates the sidecar's module and
  the registry glob owner in Vite's module graph (no HMR broadcast), so the
  **next** page load — a manual refresh, or the full reload Vite issues when
  authored `index.ts` changes — re-reads the fresh composition.

Together: editing a slide's source hot-reloads the page as today, and the
reload comes back with the latest persisted composition. Restarting the dev
server does the same. The live session never reloads because of its own
writes.

## Error handling and edge cases

- Endpoint write failure (server stopped, disk error): console warning, the
  deck stays dirty, the `Persist` chip shows `error`, and the next commit
  retries. No modal interruptions.
- Unknown deck id (deck added after boot, or a folder deleted on disk): the
  server answers 404; the client warns and drops that layout — the app never
  scaffolds deck folders.
- Empty route (last stop orphaned) persists as `"route": []` — an explicit
  authored-route override, distinct from a missing sidecar.
- A sidecar for a deck that no longer exists is simply never read.
- Readout: the workbench chrome shows a small `Persist` chip
  (`off` / `on` / `error`); `on` is the normal dev-session state from boot.

## Module boundaries

- `src/build/deckLayoutDevPlugin.ts` — dev-only Vite plugin: endpoint,
  validation, disk writes, module-graph refresh. Node-side; no React.
- `src/persistence/deckWriteBack.ts` — client transport: probe, debounced
  queue, retry, connection/status state. No React, no deck knowledge beyond
  ids, no filesystem.
- `src/workbench/deckLayout.ts` — `serializeDeckLayout` and
  `applyDeckLayout` (merge), both pure; no transport, no React.
- `src/decks/registry.ts` — sidecar glob + merge at build.
- `App.tsx` — probes at mount, marks decks dirty on the existing commit
  handlers, owns the readout chip state.

## Testing

TDD; gate `npx tsc -b && npx vitest run`:

- `deckLayout.test.ts` — serialization (route mapping, per-deck filtering,
  multi-frame collapse, orphan membership, empty route) and merge (route
  replacement, stale-id filtering, position overrides, version fallbacks).
- `registry.test.ts` — fixture sidecars reorder/orphan a fixture deck;
  malformed sidecar falls back to authored.
- `deckLayoutDevPlugin.test.ts` — node-env: deck-id validation rejects
  traversal and unknown decks; shape validation; a valid write lands
  pretty-printed JSON in a temp decks root.
- `deckWriteBack.test.ts` — mocked `fetch`: probe drives status; writes
  debounce and serialize; in-flight-write races keep newer layouts; failures
  mark error and retry; 404 warns and drops.
- `App.test.tsx` — with the transport mocked as enabled, a bracket-key
  reorder persists one layout for the edited deck only; disabled transport
  writes nothing; the chip surfaces status.

## Out of scope

- The `--inline` single-file export and stage-first boot (next slice).
- Camera-target editing (nothing in the UI edits them).
- Stage-level/global composition persistence (deliberately never).
- Any browser-side filesystem access (File System Access API) — superseded;
  hosted-viewer persistence, if ever wanted, is a future slice.
- Writing authored `index.ts` or scaffolding new deck folders from the app.
- Image/video asset strategy for the export artifact (next slice's spec).
