---
kind: plan
status: landed
updated: 2026-07-25
spec: docs/specs/2026-07-24-final-polish-spec.md
---
# Final 0.1 polish — execution plan

## What actually happened

Four planned waves became seven: every wave's adversarial review found real
defects, so each was followed by a fix round (2b, 3b, 4b). That review is the
load-bearing part of this process and it earned its cost every time — the
defects it caught were, in order: a command that resolved, called
`preventDefault`, and dispatched to nothing behind two green tests; a
save guard that trapped the operator in the authoring surface with no exit;
an artifact keyboard dead end where a focused button swallowed every
drill-down key and the route controls were hidden; and an export guard that
passed a slide imported but never materialized. None were visible to a green
gate. Three separate defects were tests written to match the implementation
rather than the requirement — the highest-yield category by a wide margin.

Deviations from the plan as written:

- **U10 (P4a contain-fit) was never built.** Evidence first: measuring every
  text leaf's rect on all six decks showed five clean on both surfaces after
  the unit repairs, and the sixth (freight) fixable in its own stylesheet.
  Building a whole-app transform would have been waste. The asymmetry the
  spec was aimed at is real and now measured — a card composes at 960×540
  while the presentation gets the window, so `rem` ceilings make text ~1.85×
  larger relative to a card — but it does not need solving as a class to ship.
- **freight needed more than the plan assumed.** A flex column did not fix it
  (the packing list overflowed its flex item onto the note anyway); the deck
  now carries `container-type: size` and a short-container block, because
  height is the only signal separating a card from the presentation surface.
- **The `?draw=` retirement ruling held**, and the operator ratified it
  2026-07-25. Censused, retired, taxonomy row updated.
- **W2 (cross-deck demo) was added** once P6 made it possible — it is the
  first real use of the drill-down and the thing that exposed the borrowed-
  cargo export-settings bug.

### Open for the operator

1. **Pick a card treatment** (P7) — **deferred to a later session
   2026-07-25**; the bench stands until then. Two candidates on the-lab's
   bench. Watch item for whoever picks up: at the 11–38% zoom the canvas
   actually runs at, both candidates' active indicators are effectively
   invisible — the indicator wants sizing that survives the canvas
   transform before either ships.
2. **The settings tab mnemonic** cannot exist as asked: a chrome tab renders
   its icon *or* its label, never both, and settings is the ShuttleMark. Say
   the word and it becomes a SETTINGS text tab matching the other four.
3. **A run started from a canvas card** escalates into the presentation
   scene. It now exits in one Escape, back to the canvas — but the old modal
   opened *over* the card and never left it. Confirm the escalation is wanted.
4. **Contain-fit as a class** — deferred, not rejected. See above.

Decomposes [the spec](../specs/2026-07-24-final-polish-spec.md) into dispatchable
units. P9 (Spectra Life performance) already landed in prep — `a40b0a0` — and is
recorded in the spec as history, not work.

## Execution model

Four waves. Within a wave, units are **file-disjoint** and run in parallel; across
waves they are serialized because the shared files (`CanvasScene.tsx`,
`global.css`, `decks/README.md`) cannot take two writers.

The house protocol governs:

- Units own **scoped** checks only — `npx vitest run <their paths>` plus
  `npx tsc --noEmit`. **Never `npm run gate`** inside a unit: mid-wave full runs
  read sibling units' half-finished edits as failures.
- The orchestrator owns the full gate, the adversarial review, staging, and
  commits. One wave = one commit.
- After each wave: full gate → **one opus adversarial review over the combined
  diff** → fix-route back to the originating unit via SendMessage → commit.
- A unit that finds its brief mathematically unsatisfiable reports **BLOCKED**
  with its diagnosis rather than forcing a green.
- Browser-pane ownership is declared per unit. Only one unit per wave may hold
  the pane; everyone else is told not to touch it.

## Orchestrator rulings

Decisions taken to keep dispatch unblocked while the operator is away. Both are
cheap to reverse and flagged for review at weave.

1. **`?draw=` retires** (the spec's one open ratification). The standalone route
   is the *only* consumer of `DrawingSurface`'s non-embedded chrome branch, has
   no keymap, no test coverage, and its Preview chip reloads back into itself.
   Keeping it means maintaining a second authoring entry point that is worse than
   the embedded one in every respect. Retire the route *and* the non-embedded
   branch, census-first per house discipline (`grep -rn "draw="` before deletion).
   Recorded here rather than silently executed — overrule at weave and it comes
   back in one revert.
2. **P4(a) card contain-fit lands behind evidence, not ratification.** The spec
   requires an operator taste checkpoint. The mechanism is built and screenshotted
   in wave 4 so the checkpoint has something to judge; it does **not** sweep the
   corpus until the operator has looked.

## Unit table

| Unit | Spec | Scope | Model | Pane |
| --- | --- | --- | --- | --- |
| U1 | P3 | Deck order: freight last | haiku | no |
| U2 | P8 | `T` settings, `]` theme, `[` fit + mnemonic | sonnet | no |
| U3 | P1 | Drop the host pin; origin check in `devEndpointKit` | sonnet | no |
| U4 | P4(b)(c) | Deck CSS unit repairs, guard test, README doctrine | sonnet | no |
| U5 | P2, P5(a) | Grid boot, free-mode persistence, post-stamp nav | sonnet | **yes** |
| U6 | P5(c)(d) | Drawing fit/save/endpoint guards; retire `?draw=` | sonnet | no |
| U7 | P6 | Drill-down reducer + state + dev host; retire the modal | sonnet | no |
| U8 | P6 | Artifact host + key-set unification | sonnet | no |
| U9 | P6 | Cross-deck materialization, cargo packing, dead-link guards | sonnet | no |
| U10 | P4(a) | Card contain-fit mechanism + evidence | sonnet | **yes** |
| U11 | P7 | Bench slide: two card treatments head-to-head | sonnet | **yes** |

---

## Wave 1 — disjoint edges

Four units, fully parallel. Nothing here touches `CanvasScene.tsx`.

### U1 · P3 · freight closes the deck order

**Files:** `webapp/src/decks/registry.ts` only.

Reorder `CANVAS_DECK_ORDER` (lines 10-17) so it ends `"the-lab", "facet",
"freight"` — freight last because it showcases how artifacts get built and
shipped. Currently ends `"freight", "facet"`.

Nothing else changes. The census is already done: consumers are `registry.ts`
and `registry.test.ts`; App-level assertions read positions through
registry-derived helpers (`deckRowY("freight")`, `App.test.tsx:144`) so they
track the reorder, and `canvasScene.test.ts` composes explicit deck arrays.

**Check:** `npx vitest run src/decks src/App.test.tsx`.

### U2 · P8 · hotkey polish

**Files:** `webapp/src/app/commands.ts`, `webapp/src/app/AppChrome.tsx`,
`webapp/src/app/commands.test.ts`, `webapp/src/app/keymap.test.ts`.

Three bindings, all onto machinery that already exists:

- `chrome.theme.toggle` (`commands.ts:186`) and `canvas.overview`
  (`commands.ts:71`) are real commands with **no keys** — palette-only today.
  Give theme `]` and overview `[`. Handlers already work; this is `keys` +
  `displayShortcut` only.
- Settings is already a `SurfaceId` (`useSurfaces.ts:6`) with an `AppChrome`
  shelf entry (`AppChrome.tsx:185-191`), but **no `surface.settings` command
  exists** — hence no hotkey and no palette row. Add it with `keys: ["t","T"]`,
  grouped with the other surface commands (C/M/S/X) and matching their scoping
  exactly — do not invent new scoping.
- Give the settings shelf title the `mnemonicIndex` treatment marking **T**
  (se·**T**·tings → index 2), consistent with COMMAND→0 and EXPORT→1, even
  though settings is the icon-labeled odd tab out.

`T` is confirmed unbound; no collision. The palette and command index **derive**
from `commands.ts` — assert that the rows appear rather than assuming it.

**Check:** `npx vitest run src/app`.

### U3 · P1 · localhost, and the CORS posture

**Files:** `webapp/package.json`, `webapp/src/build/devEndpointKit.ts`,
`webapp/src/build/devEndpointKit.test.ts`, `.claude/launch.json` (census only).

Two parts, in this order:

1. **Drop `--host=127.0.0.1`** from the `dev` and `preview` scripts
   (`package.json:17`). Vite's default host is `localhost`; the pin was
   inherited from the original scaffold commit (64811ef), never decided. Then
   census `127.0.0.1` repo-wide and report stragglers. `.claude/launch.json`'s
   `dist-static` binds it for its own python server — report it, leave it.
2. **Origin check, permissive to CLI** (ratified; closes the O10 item). In the
   shared `devEndpointKit`, every `/__shuttle/*` **write** endpoint requires
   that *if* an `Origin` header is present it matches the dev server's own
   origin; requests with **no** `Origin` (curl, `npm run new`, agents) pass
   unchanged. Browsers always attach `Origin` to cross-origin POSTs, so the
   any-localhost-page-can-write vector closes while same-origin app surfaces
   (Create, drawing save, export) and the CLI are untouched.

Implement once in the kit so every endpoint inherits it. Write the allowlist
against the post-change origin. Tests must cover all three cases: matching
Origin passes, mismatched Origin refuses, absent Origin passes.

**Check:** `npx vitest run src/build`.

### U4 · P4(b)(c) · deck CSS repairs, guard, doctrine

**Files:** `decks/clockwork/**/*.css`, `decks/freight/**/*.css`,
`decks/facet/**/*.css`, `decks/drawn-overview/**/*.css`,
`decks/the-lab/**/*.css`, `webapp/src/slides/BlankSlide.css`, a new stylesheet
contract test beside `webapp/src/styles/globalCss.test.ts`, `decks/README.md`.

These are bugs regardless of what P4(a) decides about the card mechanism — do
not wait on it, and do not touch `Slide.tsx` or `global.css` (U10 owns those).

- **clockwork** — `.clockwork-plate` has no `container-type` and uses `vw` **19
  times**, so its type is constant-pixel in *both* scenes (h1 at 99px) while the
  plate's SVG figure (`preserveAspectRatio="meet"`) scales to 0.79 in a card:
  text at 100% colliding with artwork at 79%. Add `container-type` to the plate
  and convert all 19 `vw` sites to `cqw`/`cqh`.
- **freight** — `freight-doctrine`'s monospace header wraps to two lines below
  ~1160px container width (the math is exact) while `.freight-packing`'s `top`
  is pinned at its `6.6rem` clamp-max (`freight.css:135`), so the second line
  lands on the BOM head. Fullscreen it clears by ~2px — the deck is tuned to
  fullscreen with no margin. Either drop the pinned max or reserve the header
  band in flow; pick one and say which.
- **Latent offenders**, same class: `BlankSlide.css` (`vmin`), facet (2 stray
  `vw`), drawn-overview (fixed px), the-lab (fixed rem). facet's height-driven
  `cqh` model is the house style to converge on.
- **Guard:** a stylesheet contract test asserting deck CSS contains no
  `vw|vh|vmin`, in the style of the existing `globalCss.test.ts` contract tests.
  Land the repairs first so it passes.
- **Doctrine:** amend `decks/README.md:60-63` to name the unit rule the guard
  now enforces.

Convert units; do not redesign layouts. If a conversion changes a slide's
composition rather than preserving it, that's out of scope — report it.

**Check:** `npx vitest run src/styles src/slides`, plus `npx tsc --noEmit`.

---

## Wave 2 — scene and drawing subsystem

Two units. The file split is deliberate and load-bearing: **U5 owns
`CanvasScene.tsx` outright** (including deleting the `?draw=` post-stamp
branch at :2216-2219), **U6 owns the drawing subsystem** and must not edit
`CanvasScene.tsx` at all.

### U5 · P2 + P5(a) · grid boot, free-mode persistence, post-stamp nav

**Files:** `webapp/src/scenes/CanvasScene.tsx`, `CanvasScene.test.ts`, the
layout-persistence path, `webapp/src/canvas/deckArrangement.ts` if needed,
`webapp/src/App.test.tsx` if assertions move.

**Owns the Browser pane this wave.** Verify only on the dev server port you
started; report if pane state moves without you.

1. **Addressless boot = grid + fit-all** (ratified). Apply the `grid`
   arrangement **always** on an addressless boot, with the camera at the
   fit-all overview framing — the `canvas.overview` treatment, `padding: 96`
   (`CanvasScene.tsx:1596-1610`) — centered and count-intelligent: however many
   decks are present, the zoom keeps them all in scope. Grid math already gives
   the operator's picture (`ceil(√6)` = 3 columns × 2 rows,
   `deckArrangement.ts:120-141`). The current behavior frames the *first deck*
   (`CanvasScene.tsx:225-248`, deliberate per its comment) — that is what you
   are replacing. **Addressed boots keep their contract untouched.**
2. **Route the default path through the deferred-sizing gate.** The addressless
   path computes framing at mount-time window size; the address boot already
   defers until the window has real size (`bootSizeTick`). Landing (1) is the
   moment to give the default path the same gate — otherwise the new fit-all
   framing computes degenerate values in a 0×0 automation mount, which is
   exactly where it will be verified.
3. **Persistence scoped to free mode** (ratified, partially answers O4). The
   layout sidecar's stored deck positions apply **only** when arrangement 4
   ("free") is selected. Structured arrangements (1/2/3) and the boot grid
   ignore them. Scatter survives, but only where the operator explicitly chose
   free-form.
4. **No stamp auto-enters anything** (ratified, broadened). Delete the
   new-deck+diagram special case at `CanvasScene.tsx:2216-2219` that assigns
   `?draw=<deckId>`. Also stop the ordinary post-stamp `?slide=<id>`
   navigation from over-diving — a fresh slide landing centered at fit scale
   reads as "dropped into the presentation of the new slide." Wanted: **stay at
   the canvas scene**, with the new deck/slide visibly landed (stack-lead
   promotion or equivalent indication is enough), and let the user choose to
   enter. Exact framing — hold the current viewport vs. gently frame the target
   deck with context — is yours to pick under that constraint.

**Evidence required:** boot the dev server addressless, screenshot to force
pane sizing (the pane mounts 0×0), then `window.__shuttle.census()` to show
grid arrangement and all six decks in view. Then boot `?slide=<id>` and show
the addressed contract is unchanged. Report both readouts.

**Check:** `npx vitest run src/scenes src/canvas src/App.test.tsx`.

### U6 · P5(c)(d) · drawing fixes, and `?draw=` retires

**Files:** `webapp/src/App.tsx`, `webapp/src/drawing/DrawingSurface.tsx`,
`DrawingSurface.css`, `webapp/src/drawing/BindingsSidebar.tsx`,
`webapp/src/slides/fitWorld.ts`, `webapp/src/build/deckDrawingDevPlugin.ts`,
their tests. **Do not edit `CanvasScene.tsx`** — U5 owns it and is deleting the
`?draw=` navigation from that side in the same wave.

The zoom scramble is one causal chain, not four bugs: an empty-scene save wrote
a degenerate sidecar, then unclamped fit math amplified it.

- **Empty-scene export guard** in `DrawingSurface.save()`. Saving an empty scene
  runs Excalidraw's `exportToSvg` with no guard, producing a **20×20 viewBox**
  SVG that *overwrites the correct 960×540 seed*. Never overwrite a good seed
  with a degenerate export.
- **Clamp the fit math.** `fitWorld.ts:9` contain-fit has no upper clamp: 20×20
  into a 960×540 card = 2700%, into a presentation stage = 5400–6000% — the
  operator's exact reported numbers, invisible because the SVG is empty. Clamp
  it and guard degenerate worlds. The anchor zoom write is the one unclamped
  path in the app and can exceed Excalidraw's own 3000% ceiling — clamp it too.
- **Apply the initial anchor at mount**, not from the first-draw `onChange`.
  `applyInitialAnchor` bails while `elements.length === 0`, so the stored anchor
  lands for the first time mid-gesture on the first drawn element — that is the
  "appears top-left then jumps to center."
- **Reject degenerate viewBoxes at the dev endpoint**
  (`deckDrawingDevPlugin.ts:33`), which today accepts any string starting
  `<svg`.
- **Rider (d):** `.drawing-surface` is `position: fixed; inset: 0` even in
  embedded mode. Under the canvas scene's transformed `.canvas-plane` the plane
  becomes its containing block, so pointer→scene projection is biased (the
  taxonomy's screen-vs-layout-space trap). Embedded mode must not depend on
  `position: fixed` under a transformed ancestor.
- **Retire `?draw=`** (orchestrator ruling — see above). Remove the route from
  `App.tsx:80-94` and the non-embedded chrome branch it is the sole consumer of
  (`DrawingSurface.tsx:407-437`, the top-right bindings+Preview UI whose exit is
  `window.location.reload()` — a reload straight back into `?draw=`). Census
  first: `grep -rn "draw="` across the repo, including `BindingsSidebar.tsx:47`
  which renders the address as help text. The embedded path (canvas/presentation
  → ✎ Author → `onControls`, bottom-left islands) is the sole survivor.

**Tests:** empty-drawing fit math, the clamp, a sidecar-shape guard (SVG viewBox
sanity), and the endpoint rejection.

**Check:** `npx vitest run src/drawing src/slides src/build`.

---

## Wave 3 — P6, route-based drill-down

The largest item. `U7` and `U9` run in parallel; `U8` follows `U7` because it
drives the reducer `U7` extracts.

Interaction contract, operator-stated, identical in **both** hosts:

- Clicking a bound element starts traversal of that element's designated run.
- Arrow keys walk it.
- **X or Escape** pops back to the diagram at any point.
- Stepping **forward past the last** slide pops out; stepping **backward past
  the first** pops out. The diagram is both ends of the corridor.
- Proven in the dev preview *and* the compiled artifact. Both are acceptance
  criteria, not one.

### U7 · reducer, state, dev host; the modal retires

**Files:** new `webapp/src/slides/drilldownRun.ts` + test, new drill-down
context module, `webapp/src/scenes/CanvasScene.tsx`, `DiagramSlide.tsx`,
delete `webapp/src/slides/DrilldownModal.tsx` and its CSS.

- **Extract the corridor into a pure reducer.** `DrilldownModal.move()` already
  implements the exact semantics (past either end ⇒ close). Port it up into
  `drilldownRun.ts` as pure functions over `{runSlideIds, index}` so both hosts
  drive one implementation instead of two. Unit-test the reducer directly —
  every boundary, both directions.
- **State home is `CanvasSubject`**, patched atomically:
  `{runSlideIds, index, returnSlideId}`. Not `DiagramSlide` — the diagram
  unmounts while the target presents.
- **Channel is a host-provided React context.** `slide.content` is a pre-built
  element, so no prop can reach `DiagramSlide`; context also sidesteps a
  registry↔DiagramSlide import cycle. Replace the modal's `setOpen` with a host
  call through it.
- **Escape** slots into the existing `surface.dismiss` peel order as a new
  layer; `nav.left/right` branch to run-walking while a run is active.
- Retire `DrilldownModal`, its CSS, and its **capture-phase key hijack** — the
  app keymap becomes the owner.
- **Rider to decide and state:** the diagram's pan/zoom/theme state resets on
  return (fresh mount). Lift it or accept it — either is fine, but say which and
  why in your report.

**Check:** `npx vitest run src/slides src/scenes`.

### U8 · artifact host + key-set unification

**Depends on U7.** Read `drilldownRun.ts` as U7 left it and drive that reducer —
do not reimplement the semantics.

**Files:** `webapp/src/present/PresentationApp.tsx` + test,
`webapp/src/app/commands.ts` / `keymap.ts` for the key set.

Exported artifacts run a **separate** `PresentationApp` with its own route walk,
key handling, and hash addressing. The modal worked in both registers because it
was self-contained in the slide; the route-based version must be hosted by both.

Close the logged key-set divergence while you are here: the canvas keymap binds
**arrows only**, the artifact binds arrows + Space + PageUp/PageDown + Home/End
and **has no Escape at all**. The operator's both-registers contract demands
matching hotkeys — both hosts speak the full set: arrows, Space, PageUp/Down,
Home, End, X, Escape.

**Check:** `npx vitest run src/present src/app`.

### U9 · cross-deck materialization, cargo, dead-link guards

**Files:** `webapp/src/build/deckTranscodePlugin.ts`,
`deckScopePlugin.ts`, `deckDrawingDevPlugin.ts`, their tests,
`decks/README.md`. Does not touch scene or present code.

Deck builds scope by **literal glob-rewrite** — an artifact's registry contains
exactly one deck — so a binding naming a foreign slide id ships as a **silent
dead link**. The one mechanism that survives scoping is a **direct ESM import**:
borrowed slides get materialized into the exporting deck's `slides` array *by
reference* to the owning deck's definition. Re-declaring them would trip
`composeCanvasScene`'s duplicate-id throw. Materialized slides may sit off-route
as orphans — that is fine and intended.

Ratified posture: **all-inclusive**. A borrowed slide bakes into the artifact
fully functional, cargo and behavior included.

- **Cargo is a must-fix, not a refusal.** `deckTranscodePlugin` packs only the
  exporting deck's `assets/` dir, so a borrowed slide carrying cargo currently
  ships master bytes unpacked. Borrowed decks' assets must pack like the
  exporting deck's own.
- **No dead links, ever.** Two checks: an authoring-time existence check at the
  sidecar endpoint (today *nothing* validates that a bound id exists — foreign
  ids pass validation silently), and an export-time check that every baked
  binding id resolves within the artifact's materialized slides. **Fail the
  build loudly**; never ship a silent no-op.
- Document the materialization convention in `decks/README.md`.

Note the baked SVG's `data-bound-slides` attribute is the **shipped** binding
carrier — artifacts never read the json sidecar.

**Check:** `npx vitest run src/build`.

---

## Wave 4 — the taste-dependent tail

Both units produce **evidence for the operator**, not a finished verdict.

### U10 · P4(a) · card contain-fit mechanism

**Files:** `webapp/src/slides/Slide.tsx`, `webapp/src/styles/global.css`.
**Owns the Browser pane.**

Render slide content at a fixed design resolution and `transform: scale()` it
into the card, so a canvas card is an exact miniature of the presentation view.
This is the operator's "portal" idea in its cheap form — a static CSS transform,
not a per-frame reprojection. Contain-fit math already exists in-tree
(`fitWorld.ts`); the insertion point is the `Slide` wrapper.

**Scope is card-local and scale-down only.** The presentation surface **stays
fluid** by operator direction — maximize screen use, no pinned resolution. Cards
scale *down* from the design box, which is the benign direction; the modal's
cramp came from scaling *up*.

Riders: self-measuring slides (Plasma, Life, Bounce, Attention, the Diagram
canvas) need a DPR/backing-store re-check under the new transform — Life's
sprite cache in particular rebuilds on resize and must not thrash.

**Do not sweep the corpus.** Land the mechanism, then produce screenshots of
freight and clockwork cards before/after for the operator's taste checkpoint.
Full readability at card scale is explicitly **not** required — zoom exists.

**Check:** `npx vitest run src/slides src/styles`.

### U11 · P7 · card treatment bench

**Files:** a new test-bench-template slide in `decks/the-lab/`, stamped via the
scaffold kit. **Owns the Browser pane** (coordinate with U10 — run these
sequentially if the pane is contended).

Stamp with `npm run new -- slide the-lab "<name>" --template test-bench` from
`webapp/` — dogfooding the kit is part of the point. The bench's ExperimentA/B
anatomy hosts **two candidate card treatments head-to-head**: mock cards side by
side showing the resting state *and* the accent-state family.

Today's card is `.slide` (`global.css:235-247`): paper pinned white
(`rgba(255,255,255,0.92)`) in **both** themes — a standing decision per its
inline comment, so a themed ink border wouldn't vanish in dark — 1px ink border
at 10%, `--shuttle-radius-slide`, panel elevation shadow. Accent states (active,
stack-lead hover, dragging, orphan-dashed) live at `:157-232`; collapsed decks
render a three-card stack illusion via `::before/::after` (`:276+`).

Constraints: subtle over loud; works in both themes; the pinned-white decision
gets **revisited or reaffirmed explicitly**, never silently flipped; the accent
states stay legible against whatever new resting state you propose. Fold in O8's
active-slide/active-deck indicator styling.

**Do not touch `global.css`.** The bench is where the operator chooses; the
winner moves to `global.css` in a later pass, and the bench slide is retired
census-first once it lands (unless it earns its keep as a chrome-design bench).

Screenshot both candidates in both themes for the operator.

**Check:** `npx vitest run decks/the-lab` (or the colocated shape test path).

---

## Acceptance

The turn is done when: the full gate is green with every wave landed; the
addressless boot shows six decks in a grid; a diagram drill-down traverses
borrowed slides and pops out correctly in **both** the dev preview and an
exported artifact, cargo included; and the operator has judged the two taste
checkpoints (card contain-fit, card treatment). O6 (Pages hosting) stays out of
scope unless the turn runs short.
