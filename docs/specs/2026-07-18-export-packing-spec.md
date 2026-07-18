---
kind: spec
status: living
updated: 2026-07-18
---

# Export packing — UI export with options, masters as authored truth

The authoring tool gains a dev-only export surface: pick packing settings (codec and
quality per cargo kind), watch real projected weights move, and export the deck at those
settings. The packing doctrine reverses: decks commit high-quality masters and the
authoring tool always shows them; compression happens at export, governed by a committed
sidecar. Freight retools into the living demo. Approved by the operator 2026-07-18.

## Settings contract

`decks/<id>/deck.export.json`, committed, versioned:

```json
{
  "version": 1,
  "image": { "codec": "webp", "quality": 80 },
  "audio": { "codec": "aac", "bitrate": 64 },
  "video": { "codec": "h264", "crf": 26, "maxHeight": 540 }
}
```

- Codecs: image `webp | avif`, audio `aac | opus`, video `h264 | vp9`.
- Absent sidecar or absent kind = pass-through: the build inlines the committed bytes
  unchanged (today's behavior).
- `src/persistence/exportSidecar.ts` owns validation and default-merging, mirroring
  `layoutSidecar.ts`: pure functions, malformed sidecars warn and fall back.

## Dev service — `deckExportDevPlugin`

Sibling of `deckLayoutDevPlugin` (`apply: "serve"`), same JSON-only CORS posture:

- `GET/POST /__shuttle/export-settings` — read/write the sidecar for a deck. Writes
  validate through `exportSidecar` and never scaffold deck folders.
- `POST /__shuttle/transcode` `{deckId, settings}` — transcode every asset under
  `decks/<id>/assets/` (README.md excluded) with cwebp/ffmpeg into a gitignored cache
  (`node_modules/.cache/shuttle-transcode/` keyed by content hash + settings hash).
  Returns `{toolsAvailable, items: [{file, kind, masterBytes, packedBytes, error?}]}`.
  Cache hits answer instantly; per-asset failures ride in `error`, not batch failure.
- `POST /__shuttle/export-run` `{deckId}` — run the deck build (the same path
  `scripts/export-deck.mjs` takes) and return `{artifactPath, artifactBytes}` or the
  build's stderr tail on failure.

Asset kind is derived from extension: png/webp/avif → image, wav/m4a/opus → audio,
mp4/webm → video; anything else passes through untranscoded.

## Build plugin — `deckTranscodePlugin(deckId)`

`apply: "build"`, deck builds only, ordered before `viteSingleFile`:

- Reads the deck's sidecar, transcodes masters through the same cache module, and
  substitutes packed bytes for each asset module before inlining. Dev is never
  transcoded — the authoring tool shows master quality.
- Bakes `__SHUTTLE_EXPORT_SETTINGS__` via `define` (like `__SHUTTLE_DECK__`): the
  settings that packed the artifact plus a per-asset manifest of master byte weights
  (the artifact carries only packed bytes, so master weights cannot be measured there);
  `null` when pass-through.
- Missing bench tools fail a deck build that has a sidecar demanding transcodes — an
  export at chosen settings must not silently ship masters.
- The transcode/cache core lives in `src/build/transcode.ts` shared by dev plugin and
  build plugin; the tool spawns go through an injectable runner so tests fake them.

## App surface

A dev-only "Export deck…" command in the palette opens a compact export panel (palette
family; one surface open at a time): per-kind codec/quality controls bound to the
sidecar via `/__shuttle/export-settings`, projected weights per crate from
`/__shuttle/transcode` (debounced on settings change), gross weight with the ×4/3
base64 surcharge, and an Export button calling `/__shuttle/export-run`. The command is
absent when the endpoint is unreachable (same detection posture as layout writeback) and
never exists in artifacts.

## Freight retool — four stops, one cargo set

The deck's own masters are the specimens everywhere; the `scale-*` exhibit files retire.

1. `freight-doctrine` — "Compress before you crate." The doctrine rules condense to one
   line per kind inside a live bill of materials: every crate the deck carries, master
   weight → packed weight at current settings, per-crate ratio, gross master/packed
   totals with the base64 surcharge, and the embedded export widget (same two endpoints,
   pointer-fenced). In an exported artifact the slide reads `__SHUTTLE_EXPORT_SETTINGS__`
   and weighs its real crates via fetch — the widget becomes a customs record.
2. `freight-plates` — plates regenerated as 1280×800 PNG masters; gallery as today;
   captions weigh master vs packed at current settings.
3. `freight-chime` — chime regenerated at 44.1 kHz WAV; waveform drawn from decoded
   master bytes; readout weighs master vs packed.
4. `freight-reel` — reel regenerated at 960×540 CRF 18 (visibly clean master); plays as
   content; readout weighs master vs packed.

Committed masters budget ≈ 4–5 MB for freight. `scripts/generate-freight-assets.mjs`
writes masters straight into `decks/freight/assets/` (the separate bench-compress step
retires). In dev the master/packed columns come from the transcode endpoint; in the
artifact, master weights are baked constants from the build and packed weights are
measured off shipped bytes.

`decks/README.md` rewrites the packing bullet: masters are the authored truth and the
authoring tool shows them; packing happens at export per `deck.export.json`; the build
never transcodes outside a deck export; base64 still ships every packed byte at 4/3
weight. The freight provenance README follows.

### Slide copy tone

Freight's slide copy is brief, informational, and factual: state what the slide shows
and the numbers that prove it. No hooks, catches, or marketing leads — retire lines in
the current deck of that register (e.g. "pause it, ship the file, play it on a plane",
"Video rides inside") in favor of plain statements of mechanism and measurement.
Headlines name the subject; notes state the fact.

## Amendment — the Export Palette (operator-dictated, 2026-07-18)

The export surface graduates from panel to **Export Palette**, third flavor of the
palette family (rename component, classes, labels, tests):

- **Kind toggles**: a checkbox per kind (image/audio/video); only checked kinds
  compress. Unchecked kinds are omitted from the settings sent to save/transcode
  (the sidecar's absent-kind = pass-through semantics); control values persist
  locally so re-checking restores them.
- **File list**: pinned to at most five visible rows; scrolls within itself beyond
  that.
- **Totals labels**: `master`, `compressed`, `shipped` — `shipped` is the base64
  in-HTML size, no parenthetical.
- **Deck selector**: type-to-select over the registered decks, pre-selected to the
  deck that currently has focus.
- **Summoning**: hotkey `E` (command shortcut updates to match), from the canvas
  scene *and* the presentation scene. On summon: all kind toggles checked, focused
  deck pre-selected.
- **Notification layer**: a new abstracted ephemeral-notice layer usable from both
  scenes (taxonomy entry required); the palette posts an export-success notice
  (artifact path · size) through it.
- **Freight as tutorial**: the lead slide drops its embedded controls and export
  button; it keeps the live Source/Compressed table and instructs: press `E` to open
  the Export Palette and export this deck. Artifact mode is unchanged (baked
  settings, measured sizes) with copy acknowledging the deck was exported that way.
  The slide's shipped line reads `shipped ≈ <bytes>` with no parenthetical.

## Errors

- Bench tools missing: `toolsAvailable: false`; BOM shows master weights, packed column
  reads "bench unavailable", export button disabled with the reason.
- Per-asset transcode failure: that row carries the error; the rest of the BOM lives.
- Export-run failure: stderr tail surfaces in the panel/widget.

## Testing

- Pure suites: `exportSidecar` validation/merge, cache keying, kind derivation, BOM math
  (ratios, gross, surcharge).
- Endpoint request-validation suites mirroring `deckLayoutDevPlugin.test.ts`; tool spawns
  faked through the injectable runner — no ffmpeg in CI.
- `deckTranscodePlugin` unit tests on byte-substitution and define-baking with a faked
  runner.
- Freight content-shape test moves to the four-stop route; App tests assert the palette
  command appears only when the endpoint reports enabled.
- Live proof per the taxonomy's evidence loop: drive settings in dev and watch BOM
  weights change; export; confirm the artifact's data: wires, baked settings readout,
  and measured packed weights.
