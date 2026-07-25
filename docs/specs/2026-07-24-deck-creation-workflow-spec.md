---
kind: spec
status: draft
updated: 2026-07-24
---
# Deck creation workflow

How new decks and slides come into being, for 0.1. One deterministic scaffold
kit with two mouths — the web UI's Create surface and a terminal command — so
the agentic flow and the operator flow are the same code path. No LLM codegen
anywhere in the machinery: templates are string-stamped files; agents enter
only to author content into a stamped blank.

## Decisions

- The web UI is a **stamper, not an editor**: a hotkey stamps real files to
  disk through a dev endpoint; content authoring stays with agents and the
  editor (plus the drawing surface for decks with drawings).
- **Templates are slide templates** — blank / test bench / diagram — and that
  is the only template axis. The deck wrapper (folder, meta, `index.ts`,
  shape test) is invariant scaffolding, not a template choice: a new deck is
  the wrapper plus one slide of the chosen template.
- **Template names are canonical vocabulary**: the template, its graduated
  frame component, and its taxonomy entry share one name. "Diagram" already
  matches `DiagramSlide`; the bench renames to **Test Bench** as part of its
  graduation (per the vocabulary rule, "bench" does not survive as a second
  name for the same thing).
- **The frame graduates, the stamp stays deck-side.** Every maintained
  template splits into a graduated frame component in `webapp/src` and a thin
  stampable skeleton written into `decks/<id>/slides/`. `DiagramSlide` and the
  chrome system already follow this rule; Bench graduates now.
- **New deck = N over empty canvas.** One gesture, context-resolved: N inside
  a hovered/expanded deck appends a slide to it; N over empty canvas creates a
  new deck. (As built, the keyboard focus cursor deliberately does not target
  a deck for stamping — on the composite canvas it is never null, and would
  make keyboard-only new-deck creation unreachable; hover or expansion
  targets, focus alone does not.)
- **Persistence is immediate and git is the durability boundary.** A stamp
  writes authored truth to disk at once; there is no draft state in the app.

## The scaffold kit

`webapp/src/scaffold/` — pure functions. `planScaffold({kind, deckId, slug,
template, brief?}) → {path, contents}[]`, plus deterministic edits to existing
files (append a definition to `index.ts`, append an id to the deck's colocated
shape test). Templates are committed template files with three substitutions:
deck id, slug, CSS prefix (derived, validated unique repo-wide). Stamped
output is proven by golden tests: a stamped deck must pass
`expectCanonicalDeckShape`, lint, and typecheck as-is.

The three slide templates:

- **blank** — a scoped root (`width/height: 100%; overflow: hidden`, own
  background) rendering its brief via `BlankSlide` (below). The stamp carries
  no CSS file of its own — `BlankSlide`'s placeholder face is shared across
  every blank; a fresh CSS prefix arrives only once an author replaces the
  placeholder with real content.
- **test bench** — imports the graduated `TestBenchSlide`; stubs
  `ExperimentA/B` + `SettingsA/B` per the-lab's anatomy.
- **diagram** — a `DiagramSlide` entry wired to a seeded `deck.drawing.json`
  skeleton. Precondition: the deck has no drawing yet (the sidecar pair is
  per-deck, singular); the menu hides this template otherwise. After
  stamping, the UI opens `?draw=<deckId>` so authoring starts in the drawing
  surface.

The **deck wrapper** is the invariant stamp used when creating onto empty
canvas: folder, `deck.meta.json`, `index.ts` via `rowDeckContent`, colocated
shape test, and one slide of the chosen template inside.

## Endpoint and terminal mouth

`/__shuttle/scaffold` follows the layout/drawing endpoint posture: dev-only,
validates ids and slugs against the registry and filesystem, writes only
inside `decks/`, absent from every artifact. It is the **only** endpoint
permitted to create `decks/<id>/` folders; layout and drawing keep their
never-scaffold posture.

`npm run new -- <deck|slide> <name> [--template …] [--brief …]` (from
`webapp/`) drives the same kit for terminal and agent use.

## The create flow

`slide.create` (already bound to `N`) grows its back half. With write-back
connected: N opens the minimal Create surface — template choice, name, optional
one-line brief — stamps through the endpoint, Vite HMR mounts the blank, and
the camera moves as `createSlideAtPoint` does today. The menu is the same
three templates in both contexts; "diagram" is hidden inside a deck that
already has a drawing. Slide ids derive as
`<deck>-<slug>` from the typed name; deck ids are the slug. New slides append
to the deck's `index.ts` definitions (row placement and route derive). New
decks join the canvas in registry order (absent from `CANVAS_DECK_ORDER`,
they trail alphabetically) and the camera flies to them; cursor-point deck
placement waits on free-arrangement persistence, which does not exist yet.

Without write-back (static host, artifact), N degrades to today's ephemeral
in-memory slide.

## Brief-as-ticket

The blank template renders its own brief: a `BlankSlide` component
(`webapp/src/slides/`) shows the operator's one-liner as designed placeholder
content and carries a `data-blank` marker; the brief also seeds `searchText`.
The agent workflow is concrete: grep `decks/` for `BlankSlide`, author each
hit against its embedded brief, remove the import. An exported deck with
unfilled blanks ships them rendering their briefs — visible pending work, not
a blank rectangle.

## Persistence policy

Three kinds of state, unchanged, now with creation slotted in:

- **Authored truth** (committed): meta, `index.ts`, slides, drawing sidecars,
  export sidecar. Scaffolds write these directly at stamp time.
- **Machine-written local state** (gitignored): `deck.layout.json`, debounced
  write-back. Unchanged.
- **Artifact**: `dist/`, produced at export. Unchanged.

A stamped-but-unfilled deck is pending work in `git status`; abandoning it
is `git clean`; finishing it is a commit. No database, no drafts, no sync.

## Enabling work

- **Corpus counts derive from the registry.** The search-total and deck-row
  assertions in `App.test.tsx` and the registry id list compute from the
  registry instead of hardcoding, so creation touches only `decks/<id>/` and
  the gate stays green with blanks mounted.
- **Per-deck shape tests colocate.** `src/decks/<id>.test.ts` moves to
  `decks/<id>/deck.shape.test.ts` (deck-colocated discovery already works) so
  the kit's deterministic id-append stays inside its write scope.
- **The bench graduates as Test Bench** to `webapp/src` (frame, settings
  primitives, tones), following the chrome system's path — one vocabulary
  migration: `BenchSlide` → `TestBenchSlide` and the taxonomy's Bench entry
  renames with it; the-lab keeps its experiments and remains the worked
  example. Graduated frames are deck-author-facing API and carry the same
  stability posture as `rowDeckContent`.
- **decks/README** documents the template↔demo mapping (the-lab ↔ test
  bench, drawn-overview ↔ diagram, clockwork/spectra/facet ↔ blank-style
  bespoke content, freight ↔ cargo) and notes that unanchored bespoke decks
  (drawn-overview) remain first-class — they simply refuse scaffolded
  appends. (service-overview, the original bespoke example, was retired
  before this landed: the drawing/diagram implementation made it obsolete.)
- **taxonomy.md** gains the template vocabulary: Template (the axis), Blank,
  Test Bench (renamed), Diagram Slide (already present), Deck Wrapper,
  Anchor, and **Create** (not Summon — the command was already labeled
  "Create slide", and "summon" is the existing surfaces verb).

## Out of scope

- In-browser content editing of any kind.
- Creation from a static host or exported artifact.
- Cursor-point spatial placement of new decks (needs arrangement
  persistence).
- Template menu extensibility beyond the three templates named here.

## Testing

Golden tests on the kit (stamped output passes shape/lint/type as-is); unit
tests on slug/prefix derivation and `index.ts` append edits; endpoint tests
mirroring the drawing endpoint's validation suite (id traversal, non-deck
paths, malformed payloads); an App-level test that the Create surface
respects write-back status; the existing per-deck suites keep covering the
graduated Test Bench from its new home.
