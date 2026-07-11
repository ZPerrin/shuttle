---
kind: spec
status: ideation
updated: 2026-07-11
---
# Deck write-back design

## Goal

Deck edits made in the app — route reorder, orphaning, splice-back, `[` / `]`
— currently live only in React state and evaporate on reload. This slice
persists them into the deck folder via the File System Access API, so the
deck folder remains the single shareable artifact and the app remains a
compositional viewer over `decks/`.

Two decisions anchor the design, per operator direction:

- **The deck folder is the artifact; the composition is algorithmic.** No
  stage-level persistence file. The global stage keeps deriving its
  arrangement and concatenated route from whatever `decks/` contains.
- **Authored `index.ts` stays a program.** UI edits land in a UI-owned
  sidecar that the loader merges over authored structure; deleting the
  sidecar reverts the deck to its authored layout.

This is the write-back slice deferred by
[2026-07-08-chain-graph-orphaning-design.md](2026-07-08-chain-graph-orphaning-design.md).
The follow-on slice (single-file `--inline` export booting into stage view)
consumes what this one persists.

## The sidecar

`decks/<id>/deck.layout.json`, written only by the app:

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

`buildDecks()` in `src/decks/registry.ts` gains a third eager glob for
`decks/*/deck.layout.json` and merges each sidecar over its authored deck:

- `route`: replaces the authored route after filtering to scene ids that
  exist in the deck (stale ids from deleted scenes drop silently).
- `scenes`: per-id `x`/`y` override onto the authored scene definitions.
- Malformed JSON or wrong version: warn and fall back to authored values.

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

## Connection and write path

New module `src/persistence/deckWriteBack.ts` owns all FSA contact:

- **Connect** — a command-palette entry ("Connect decks folder") calls
  `showDirectoryPicker({ mode: "readwrite" })`. The picked directory must
  contain the deck folders (validated by probing for `<deckId>/deck.meta.json`);
  otherwise the connection is rejected with a warning. The handle lives in
  memory for the session — no IndexedDB handle persistence in v1
  (reconnecting is one command).
- **Write** — `persistDeckLayout(deckId, layout)` resolves
  `decks/<id>/deck.layout.json` (`create: true`) and writes pretty-printed
  JSON. Writes are debounced (~500 ms per deck) and serialized so a drag
  burst produces one write.
- **Trigger** — the existing single commit path in `App` fans out here:
  `applyRouteFrameOrder`, `orphanScene`, `insertScene`, `removeRouteStop`,
  and `appendCurrentFrameToRoute` each mark their deck dirty after
  committing state. Not connected → no-op; the app behaves exactly as today.
- **Serialization** — a pure `serializeDeckLayout({ deck, scenes,
  routeFrameIds, frames })` computes the sidecar object; the FSA module only
  moves bytes.

Feature detection: no `showDirectoryPicker` (Firefox, Safari) → the palette
command does not register. Chromium is the authoring environment; viewing
remains universal.

## Dev-server behavior

The registry's eager glob makes Vite watch sidecar files, so the app's own
write would trigger a full dev reload mid-session. `vite.config.ts` adds
`server.watch.ignored: ["**/deck.layout.json"]`: self-inflicted reload storms
disappear, and sidecar changes (the app's own, or external edits) apply on
the next manual reload. Because the sidecar always equals the state the app
just committed, that reload is idempotent.

## Error handling and edge cases

- Permission revoked mid-session or write failure: console warning, the deck
  stays dirty, and the next commit retries. No modal interruptions.
- Deck folder missing inside the connected directory (new deck added after
  connect): `getDirectoryHandle` without `create`; a miss warns and skips —
  the app never scaffolds deck folders.
- Empty route (last stop orphaned) persists as `"route": []` — an explicit
  authored-route override, distinct from a missing sidecar.
- A sidecar for a deck that no longer exists is simply never read.
- Readout: the workbench chrome shows a small `Persist` chip
  (`off` / `on` / `error`) so write-back state is visible on the canvas
  without new chrome surfaces.

## Module boundaries

- `src/persistence/deckWriteBack.ts` — FSA handles, validation, debounced
  writer, connection state. No React, no deck knowledge beyond ids.
- `src/workbench/deckLayout.ts` — `serializeDeckLayout` and
  `applyDeckLayout` (merge), both pure; no FSA, no React.
- `src/decks/registry.ts` — sidecar glob + merge at build.
- `App.tsx` — marks decks dirty on the existing commit handlers; owns the
  connect command and the readout chip state.

## Testing

TDD; gate `npx tsc -b && npx vitest run`:

- `deckLayout.test.ts` — `serializeDeckLayout` (route mapping from frame ids,
  per-deck filtering on a composed route, multi-frame collapse, orphan
  membership, route-only output); `applyDeckLayout` (route replacement,
  stale-id filtering, position overrides from hand-authored sidecars,
  malformed/versioned fallbacks).
- `registry.test.ts` — a fixture sidecar reorders and orphans a fixture
  deck's scenes; malformed sidecar falls back to authored.
- `deckWriteBack.test.ts` — mocked FSA handles (jsdom has none): connect
  validation accepts a decks dir and rejects others; writes debounce and
  serialize; failure marks error state and retries on next commit.
- `App.test.tsx` — with a stubbed writer connected, a bracket-key reorder
  produces one persisted layout whose route matches the new order; when not
  connected, no writes occur.

## Out of scope

- The `--inline` single-file export and stage-first boot (next slice).
- Camera-target editing (nothing in the UI edits them).
- Stage-level/global composition persistence (deliberately never).
- IndexedDB handle persistence across sessions.
- Writing authored `index.ts` or scaffolding new deck folders from the app.
- Image/video asset strategy for the export artifact (next slice's spec).
