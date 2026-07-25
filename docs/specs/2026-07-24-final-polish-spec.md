---
kind: spec
status: landed
updated: 2026-07-25
plan: docs/plans/2026-07-24-final-polish-plan.md
---
# Final 0.1 polish

> **Outcome (2026-07-25).** P1–P3 and P5–P9 landed. **P4 landed as its
> deck-local half only** — the specced contain-fit mechanism (P4a) was
> retired on measured evidence: with the unit repairs in, five of six decks
> show zero text-on-text overlap on both surfaces, and the one deck that
> still collided (freight) was fixed inside its own stylesheet. **P7 is
> half-landed by design** — the bench exists with two candidates and awaits
> the operator's pick. Gate 652 → 743. See the plan for the wave-by-wave
> record and the operator decisions still open.

Sand the rough edges before teammates get the tool. Source material is the
operator's stream-of-consciousness pain-point dump, taken while operating the
app; each item below is grounded against the code before it becomes work. The
dump arrives in rounds — this spec grows as rounds land, then hardens for
workflow dispatch.

Items carry a **P-number** (dump order), a grounding section (what the code
actually does), the intended change, and any decision the operator must
ratify. Independent items are workflow-dispatchable as written.

## P1 — Dev server answers to `localhost`

**Pain.** Typing `127.0.0.1` is tedious; operator wants `localhost`, unsure
whether the blocker is machine config or Vite config.

**Grounding.** It is repo config, and only cosmetically: `webapp/package.json`
pins `"dev": "vite --host=127.0.0.1"` (and `preview` likewise). The pin dates
to the original app scaffold commit (64811ef) — inherited, never a deliberate
decision. Because of it the server binds IPv4-only and Vite prints
`http://127.0.0.1:5189/` URLs, which is what gets copied around. Plain
`http://localhost:<port>` already *connects* fine today (verified live:
curl 200 + Browser-pane boot against the running 5173 server; /etc/hosts is
standard, localhost resolves `::1` then `127.0.0.1`, clients fall back).

**Change.** Drop the `--host=127.0.0.1` pin from both scripts (Vite's default
host is `localhost`), so printed and copied URLs read `localhost`. Census
`127.0.0.1` repo-wide for stragglers (`launch.json`'s `dist-static` binds it
for its own python server — decide whether to align it).

**CORS posture (RATIFIED 2026-07-24, closes the O10 ratification):**
origin check, permissive to CLI. Every `/__shuttle/*` **write** endpoint
requires that *if* an `Origin` header is present it matches the dev
server's own origin; requests without `Origin` (curl, `npm run new`,
agents) pass unchanged. Browsers always attach `Origin` to cross-origin
POSTs, so the any-localhost-page-can-write vector closes; same-origin app
surfaces (Create, drawing save, export) are unaffected. Implement once in
the shared dev-endpoint kit (`devEndpointKit`), after the host change so
the allowlist is written against the final origin. Note in the O10
ratification list that this one is decided.

## P2 — Addressless boot lands on the grid overview

**Pain.** This is still demo-shaped and about to be shown around; the default
view should be what hotkey `3` gives on the canvas scene — the deck grid, two
rows of three, centered in the viewport — because it represents the product at
a glance.

**Grounding.** Hotkey `3` is `arrange.grid` (`webapp/src/app/commands.ts:94`)
→ `setDeckArrangement("grid")` (`CanvasScene.tsx:1697`). Grid math already
yields the operator's picture: `ceil(√6)` = 3 columns × 2 rows for the
six-deck corpus (`webapp/src/canvas/deckArrangement.ts:120-141`). The current
addressless boot instead frames the *first deck* comfortably
(`CanvasScene.tsx:225-248`, deliberate per its comment); a URL address
overrides via the one-shot boot effect.

**Change (RATIFIED 2026-07-24).** Addressless boot = grid arrangement
applied **always**, camera at the fit-all overview framing (the
`canvas.overview` treatment, `padding: 96`, `CanvasScene.tsx:1596-1610`),
centered — count-intelligent: however many decks are present, the zoom
keeps them all in scope. Addressed boots keep their contract untouched.

**Persistence posture (ratified with it; partially answers O4):** persisted
deck locations are **scoped to free mode** — the layout sidecar's positions
apply only when arrangement 4 ("free") is selected; the structured
arrangements (1/2/3) and the boot grid ignore them. Scatter survives, but
only where the operator explicitly chose the free-form arrangement.

**Watch.** The addressless path computes framing at mount-time window size
(the O3 resize-staleness note; degenerate in 0×0 automation mounts) —
landing this change is the natural moment to route the default path through
the same deferred-sizing gate the address boot already has.

## P3 — freight closes the deck order

**Pain.** Swap the recently added facet deck with freight; freight last,
because it showcases how artifacts get built and shipped.

**Grounding.** `CANVAS_DECK_ORDER` (`webapp/src/decks/registry.ts:10-17`)
currently ends `..., "freight", "facet"`.

**Change.** Reorder to `..., "the-lab", "facet", "freight"`. Censused: the
consumers of `CANVAS_DECK_ORDER` are `registry.ts` itself and
`registry.test.ts`; App-level assertions read positions through
registry-derived helpers (`deckRowY("freight")`, App.test.tsx:144) so they
track the reorder automatically, and `canvasScene.test.ts` composes explicit
deck arrays. Genuinely a two-line change plus gate.

## P4 — Canvas-scene slide previews: the cramp

**Pain.** Previews are generally good but some content is cramped. Freight's
deck title superimposes the first slide's copy in the canvas scene; clockwork
likely too. Titles run comparatively large. "An attempt was made to keep it
intelligently scaled" but the squish to the card's form factor is displeasing.
Operator is idea-open: full-fidelity portal/crop into a wider aspect while
panning (maybe too costly), or simply scaling content down more; full
readability at card scale is *not* required — zoom exists and is intuitive.

**Grounding (investigated, verified in code).** There is **no scaling
mechanism at all** — the "attempt at intelligent scaling" is only a per-deck
CSS convention (`decks/README.md:60-63`, fluid units), unenforced. Every
slide is 960×540 real layout pixels (`webapp/src/canvas/deckLayout.ts:20`);
the only transform in the canvas scene is the whole-plane viewport zoom.
Three compounding causes:

1. **Aspect drift.** The `.slide` (2rem) + `.slide-content` (1.5rem) padding
   pair (`global.css:235-247`, `:318-329`) turns the 16:9 card into an
   **848×428 content box — aspect 1.98** — while the presentation surface is
   the window (~1.6). Width-driven units get ~24% less vertical room in a
   card than fullscreen.
2. **Clamp-max pins.** Deck CSS is `clamp(min, Ncqw/vw, max)` everywhere; at
   fullscreen widths most clamps sit at their max, so decks are tuned to a
   size where parts of the layout have *stopped scaling* — "refusing to
   scale" is literal.
3. **The "title" is not chrome** — no deck-title overlay exists (the old
   `.canvas-deck-label` was removed). What superimposes is the stack lead's
   own `<h1>`, sized by deck CSS.

Verified per deck: **freight** — `freight-doctrine`'s monospace header always
wraps to two lines below ~1160px container width (the math is exact), while
`.freight-packing`'s `top` is pinned at its `6.6rem` clamp-max
(`freight.css:135`) — the second line lands on the BOM head. Fullscreen it
clears by ~2px; the deck is tuned to fullscreen with no margin. **clockwork**
— `.clockwork-plate` has no `container-type` and uses `vw` 19 times, so its
type is *constant-pixel in both scenes* (h1 at 99px), while the plate's SVG
figure (`preserveAspectRatio="meet"`) scales to 0.79 in the card — text at
100% collides with artwork at 79%. Same latent class in `BlankSlide.css`
(`vmin`), facet (2 stray `vw`), drawn-overview (fixed px), the-lab (fixed
rem).

**Change (proposed, needs operator ratification of direction).**

- **(a) Mechanism — design-resolution contain-fit.** Render slide content at
  a fixed design resolution and `transform: scale()` it into the card, so a
  card is an exact miniature of the presentation view. This is the
  operator's "portal" idea in its cheap form — a static CSS transform, not a
  per-frame reprojection; no meaningful performance cost. The pattern
  already exists in-tree (`DrilldownModal.tsx:92-128` + `fitWorld.ts`
  contain-fit math); insertion point is the `Slide` wrapper
  (`Slide.tsx:9-15`) with the presentation surface given the same
  treatment so both scenes share one geometry. Rider: self-measuring slides
  (Plasma, Life, Bounce, Attention, Diagram canvas sizing) need a
  DPR/backing-store re-check pass under the new transform. **Scope
  narrowed 2026-07-24:** the presentation surface stays *fluid* by operator
  direction (maximize screen use; no pinned resolution — see P6's geometry
  entry), so contain-fit is a **card-local** question only: cards scale
  *down* from the design box (the benign direction — the modal's cramp came
  from scaling up). The residual mismatch — decks tuned at fullscreen
  widths lay out differently in a 960-wide design box — is what the taste
  checkpoint judges; bumping the design box toward the tuning point
  (`CANVAS_SLIDE_SIZE`, with its documented cascades) is the dial if
  miniatures read wrong.
- **(b) Deck-local repairs** (bugs regardless of mechanism): clockwork
  `vw → cqw/cqh` conversion with `container-type` on the plate (19 sites,
  enumerated); freight header/band collision (drop the pinned max or reserve
  the header band in flow); sweep the latent offenders (BlankSlide `vmin`,
  facet `vw`, drawn-overview px, the-lab rem). facet's height-driven `cqh`
  model is the house style to converge on.
- **(c) Guard + doctrine.** A stylesheet contract test — deck CSS contains
  no `vw|vh|vmin` — beside `globalCss.test.ts`, and amend
  `decks/README.md:60-63` to name the unit rule.

**Taste checkpoint.** Per the warp experiment note: land (a) + one deck's
repair, get operator eyes on a single slide's card treatment, then sweep the
corpus. Not-required-to-read-at-card-scale is accepted (zoom exists).

## P5 — Diagram-template deck creation: broken first entry

**Pain.** Creating a new deck via the Create surface with the diagram
template:

- (a) lands the operator *immediately inside* the authoring experience —
  questionable as the default at presentation level;
- (b) that first entry mounts what looks like an **older iteration of the
  authoring chrome** (bindings + preview at top right instead of the custom
  chrome bottom left), gets stuck in author mode, and neither Escape nor F
  exits (Excalidraw swallows the keys). Exiting via URL and re-entering
  mounts the *correct* chrome and everything works — so the defect is in the
  freshly-created first-entry path, not the steady state;
- (c) after re-entry, first drawn element appears at the top-left corner
  then jumps to center; zoom lands at ~6000% after clicking slides, snaps to
  100% after creating a box; preview/canvas later shows ~2000–3300% with
  content out of view. Authored content appears to persist — it's the
  view/zoom state that scrambles across enter/exit.

**Grounding (investigated, every symptom traced).**

- **(a) Auto-enter is a hardcoded asymmetry.** After a successful stamp,
  `CanvasScene.tsx:2216-2219` special-cases *new-deck + diagram* to
  `window.location.assign("?draw=<deckId>")`; every other stamp (including a
  diagram stamped as a slide into an existing deck) goes to `?slide=…`.
  Untested branch (no coverage of `?draw=` navigation anywhere), introduced
  in 6d0f530.
- **(b) The "legacy chrome" is not legacy code — it's the non-embedded
  branch of the one `DrawingSurface`.** `?draw=` mounts a standalone
  `DrawingSurface` from `App.tsx:80-94`, *before* `CanvasScene` — so no app
  keymap exists on that route at all (Escape/F genuinely unhandled;
  Excalidraw's Escape-deselect is the only consumer). Without the
  `onControls` prop the surface renders its own top-right bindings+Preview
  UI (`DrawingSurface.tsx:407-437`) — the "older iteration" look. The
  correct bottom-left chrome is `DiagramSlide`'s islands, which only mount
  on a normal entry (canvas/presentation → ✎ Author → embedded surface with
  `onControls`). And the standalone Preview chip is a trap:
  `onExit={() => window.location.reload()}` reloads **back into `?draw=`** —
  the literal "can't switch back to preview."
- **(c) Zoom scramble = an empty-scene save writing a degenerate sidecar,
  then unclamped fit math amplifying it.** Saving an empty scene runs
  Excalidraw's `exportToSvg` with no guard → a **20×20 viewBox** SVG
  *overwrites the correct 960×540 seed* (the dev endpoint accepts any
  string starting `<svg`). `fitWorld.ts:9` contain-fit has no upper clamp:
  20×20 into a 960×540 card = 2700%, into a presentation stage = 5400–6000%
  — the exact reported numbers, with nothing visible because the SVG is
  empty. The top-left-then-jump on the first drawn element:
  `applyInitialAnchor` bails while `elements.length === 0`, so the stored
  anchor is applied for the first time *from `onChange` on the first draw*,
  yanking the viewport mid-gesture; its zoom write is also the one unclamped
  path in the app (can exceed Excalidraw's own 3000% ceiling).
- **(d) Rider hazard (unreported but real):** `.drawing-surface` is
  `position: fixed; inset: 0` even in embedded mode — under the canvas
  scene's transformed `.canvas-plane`, the plane becomes its containing
  block, so pointer→scene projection is biased (the taxonomy's
  screen-vs-layout-space trap). Entering Author from the presentation scene
  is safe; nothing gates the button to it.

**Change.**

- **(a) RATIFIED 2026-07-24, and broadened:** no stamp auto-enters
  *anything*. The operator confirmed the diagram `?draw=` dive goes, and
  further: the ordinary post-stamp `?slide=<id>` navigation also over-dives
  — a fresh slide lands centered at fit scale, which reads as "directly
  into the presentation of the new slide." Wanted: **stay at the canvas
  scene as-is** — new deck/slide visibly landed (stack-lead promotion or
  equivalent indication is enough) — and let the user choose to enter.
  Exact post-stamp framing (keep current viewport vs. gently frame the
  target deck with context) is implementer's choice under that constraint.
  Still open: the standalone `?draw=` route's fate — retire, or keep as a
  dev shortcut and fix (mount keymap + notices, exit to a real address not
  `reload()`, use the embedded chrome path).
- **Fix (c) as its own cluster, valuable regardless of (a):** empty-scene
  export guard in `DrawingSurface.save()` (never overwrite the seed with a
  degenerate export); clamp `fitWorld`/anchor zoom and guard degenerate
  worlds; apply the initial anchor at mount (or not at all for empty
  scenes), never from first-draw `onChange`; reject degenerate viewBoxes at
  the dev endpoint (`deckDrawingDevPlugin.ts:33`).
- **Fix (d):** embedded mode must not depend on `position: fixed` under a
  transformed ancestor (or Author gates to the presentation scene).
- **Tests:** the post-stamp navigation branch, empty-drawing fit math, the
  non-embedded chrome mode, and a sidecar-shape guard (SVG viewBox sanity).

**Remediation note.** Done 2026-07-24: the repro session's scratch deck
(`decks/zeb-test/`, untracked on the main checkout) was deleted with operator
approval. Its final SVG had real content at 1007×502 — the degenerate 20×20
write is the *intermediate* state from the empty-scene save, later
overwritten by the first real draw; the observed zoom numbers match that
intermediate plus the unclamped stored-anchor path, and the fix cluster
covers both.

## P6 — Diagram drill-down rides the route, not a modal

**Pain / intent.** The drill-down modal is baggage: presenting the bound
slide through the presentation scene has "almost the same effect" without a
second fullscreen idiom. Wanted: clicking a designated element routes to that
slide *as a presentation layer*; Escape, or carouselling past either end of
the designated set, pops back to the diagram. The operator also observes the
modal renders target slides more cramped than presenting the same slide
directly from the canvas — likely the same scaling family as P4.

This is deliberately the **first seed of cross-deck composition** (now a
roadmap idea): diagram boxes routing to slides of *other* decks ("Rich
Visualizations" → spectra, data-viz → facet) to build the 0.1 demo — a
drawn overview that presents the other demo decks. Exported artifacts must
keep that routing working ("we're still ultimately just pulling all of that
together as slides").

**Interaction contract (operator-stated, 2026-07-24).** The route-based
drill-down keeps the modal's hotkey semantics; only the rendering idiom
changes:

- Clicking a bound element kicks off traversal of the designated route;
  **arrow keys** walk it, in a loop-shaped traversal.
- **X or Escape** pops back out to the diagram at any point.
- Stepping **forward past the last** designated slide pops back out to the
  diagram; stepping **backward past the first** pops back out likewise —
  the diagram is both ends of the corridor.
- The experience must be proven **in both registers**: the dev preview
  (while authoring) and the compiled/exported artifact. Both are acceptance
  criteria, not one.

**Grounding (investigated).** The pieces line up better than expected:

- **Bindings are already ordered runs.** `DrawingBinding = { slideIds:
  string[] }` (`drawingSidecar.ts:5-15`) — element → *sequence*, not single
  target — and `DrilldownModal.move()` already implements the exact corridor
  semantics (past either end ⇒ close). The interaction contract is a port
  upward, not a redesign. The baked SVG (`data-bound-slides`) is the shipped
  binding carrier; artifacts never read the json.
- **The presentation scene can already present any slide.**
  `presentedSlideId` has no route-membership check, and slide ids are
  globally unique by construction (`composeCanvasScene` throws on
  cross-deck duplicates) — cross-deck targets work at the state layer in
  the dev app today. The cross-deck blockers are peripheral: the `slides`
  prop is a deck-local literal in `index.ts`, and `BindingsSidebar` only
  lists the drawing's own deck route. No sidecar schema change needed
  (foreign ids already pass validation — indeed *nothing* validates
  existence; an authoring-time existence check is missing and should be
  added either way).
- **Cramped-modal explained — and it couples P6 to P4.** The modal lays the
  target slide out at fixed 960×540 and `scale()`s it up to the stage
  (~×1.57 fullscreen), so fixed-px type renders ~57% larger in the same
  visual area, clamps get pushed past their tuned maxima, and `vw` decks
  are catastrophic; direct presentation gives the slide the real window box
  it was tuned in. **P4 proposed generalizing exactly this contain-fit
  mechanism; P6 deletes its only in-tree user.** One geometry contract must
  be ratified for both (see the joint decision below).
- **Two presentation hosts.** The dev app presents via `CanvasScene` state;
  exported artifacts run a separate `PresentationApp` with its own route
  walk, key handling (arrows + Space/PageUp/Down/Home/End, no Escape at
  all), and hash addressing. The modal worked in both registers *because*
  it was self-contained in the slide — the route-based version must be
  hosted by both, so either a shared drill-down reducer gets extracted or
  it's implemented twice. The key-set divergence (canvas keymap binds
  arrows only; artifact binds paging keys too) is a logged review defect
  the rewrite must close — the operator's both-registers contract demands
  matching hotkeys.
- **State/protocol seams.** Drill-down state (`{runSlideIds, index,
  returnSlideId}`) belongs in `CanvasSubject` (patched atomically), *not*
  in `DiagramSlide` — the diagram unmounts while the target presents.
  Because `slide.content` is a pre-built element, no prop can reach
  `DiagramSlide`; a host-provided React context is the channel (also
  sidesteps a registry↔DiagramSlide import cycle). Escape slots into the
  existing `surface.dismiss` peel order as a new layer; `nav.left/right`
  branch to run-walking while active. Rider: the diagram's pan/zoom/theme
  state resets on return (fresh mount) — lift it or accept it, decide.
- **Export is the hard part.** Deck builds scope by literal glob-rewrite:
  an artifact's registry contains exactly one deck, so a binding naming a
  foreign id ships as a silent dead link. The one mechanism that survives
  scoping is a **direct ESM import**: borrowed slides must be materialized
  into the exporting deck's `slides` array (by reference to the owning
  deck's definition — re-declaration would trip the composite-canvas
  duplicate-id throw), where they may sit off-route as orphans. Known
  quiet breakage to guard: `deckTranscodePlugin` packs only the exporting
  deck's `assets/` dir, so a borrowed slide carrying cargo ships master
  bytes unpacked — needs a fix or a loud refusal.

**Change.**

- **Geometry, RESOLVED for P6 (operator direction 2026-07-24): the
  presentation surface stays fluid.** The operator's constraint: use as
  much of the screen as possible for the presentation and authoring
  surfaces — no pinned resolution there (a pin would tune to one person's
  display). Since route-based drill-down presents through the *real*
  presentation scene, drill-down targets automatically get the fluid
  full-window box — exactly the "much more space" the operator observed —
  and the modal's contain-fit dies with the modal. The former P4⊗P6
  conflict dissolves; what remains of the geometry question is card-local
  and lives in P4.
- **Port the corridor (RATIFIED 2026-07-24):** replace `setOpen` with a
  host call through the new context; retire `DrilldownModal`, its CSS, and
  its capture-phase key hijack (the app keymap becomes the owner; close
  the paging-key gap so both hosts speak the full key set: arrows, Space,
  PageUp/Down, Home, End, X, Escape). Extract the run-walk semantics (the
  modal's `move()`) into a shared reducer both hosts drive. The operator
  agreed to the shared-reducer / both-hosts approach explicitly.
- **Cross-deck, all-inclusive (RATIFIED 2026-07-24):** a borrowed slide is
  baked into the artifact *fully functional* — "all-inclusive," cargo and
  behavior included. So the `deckTranscodePlugin` cargo gap is a **must-fix,
  not a loud-refusal option**: borrowed decks' assets pack like the
  exporting deck's own. And **no dead links, ever**: authoring-time
  existence check at the sidecar endpoint, plus an export-time check that
  every baked binding id resolves within the artifact's materialized
  slides — fail the build loudly, never ship a silent no-op. Host-side run
  resolution against the full slide census (dev) / materialized `slides`
  (artifact); the materialization convention documented in
  `decks/README.md`. The BindingsSidebar deck-picker stays a scope dial —
  hand-authored bindings (`__shuttleDrawing.setBindings`) suffice for the
  demo if it's cut.
- **Prove in both registers** (acceptance): dev preview drill-down with
  operator eyes, plus an exported drawn-overview-style artifact whose
  bindings traverse borrowed slides — including one borrowed slide with
  cargo, packed and functional.

**Open seeds (noted, not committed).** (i) Canvas-scene visualization of
cross-deck composition — the operator floated dotted route lines where a
route borrows into another deck; explicitly undecided, parked with the
cross-deck roadmap idea. (ii) The README mega-demo: the hypothetical
overview deck that routes through every demo deck would package *all* decks
and assets into one self-contained HTML file — possibly exactly the demo
artifact the README (and O6's Pages hosting) should lead with. Refine when
the drill-down mechanism exists.

Bundles with P5 — same files, same template, one dispatch lens.

## P7 — Slide cards deserve a better first impression

**Pain.** In the canvas scene, slides read as "white, nebulous playing
cards." Nothing glaring or huge wanted — just more tasteful than what's
there. Operator explicitly unsure of the answer; only sure the current
treatment "is not it."

**Grounding.** The card is `.slide` (`webapp/src/styles/global.css:235-247`):
paper pinned white (`rgba(255,255,255,0.92)`) in *both* themes — a standing
decision, per the inline comment, so a themed ink border wouldn't vanish in
dark — with a 1px ink border at 10% opacity, `--shuttle-radius-slide`, and
the panel elevation shadow. Accent-tinted states already exist (active,
stack-lead hover, dragging, orphan-dashed at `:157-232`), and collapsed
decks render the three-card stack illusion via `::before/::after` pseudo
cards (`:276+`).

**Change (method ratified 2026-07-24): explore on a Test Bench slide,
dogfooding the kit.** Stamp a new test-bench-template slide into the-lab
(the bench's worked-example deck) via the scaffold kit — the tooling
exercising itself is part of the point. The bench's ExperimentA/B anatomy
hosts **two candidate card treatments head-to-head** (mock cards rendered
side by side with the resting state and the accent-state family), and the
operator iterates there, swapping candidates in as needed. One treatment
locked on the bench before it touches `global.css` and sweeps the real
canvas. Constraints: subtle over loud; both themes; the pinned-white-paper
decision gets revisited-or-reaffirmed explicitly, not silently flipped; the
accent-state family (active/hover/drag/orphan) must stay legible against
whatever the new resting state is. Overlaps O8's subjective tail (the
active-slide/deck indicator styling item) — fold that into the same pass.
The bench slide is scratch tooling — retire it (census-first) once the
treatment lands, unless it earns its keep as a chrome-design bench.

## P8 — Hotkey polish: T settings, ] theme, [ fit

**Pain / intent.** Three cosmetic bindings: `T` opens the Shuttle settings
shelf (reduced-motion / autosave / movable-chrome preferences), with the
settings title in the shelf carrying the same mnemonic hint the other tabs
have; the command palette reflects it; `]` toggles dark/light (adjacent to
`\` chrome-toggle, deliberately); `[` does fit-canvas.

**Grounding.** All three land on existing machinery:

- `chrome.theme.toggle` ("Toggle dark mode") and `canvas.overview` ("Fit
  canvas scene") **already exist as commands with no keys** — palette-only
  (`commands.ts:71,186`). Binding `]` / `[` is adding `keys` +
  `displayShortcut` to existing entries; handlers already work. (Fit
  canvas = the fit-all overview framing — the same treatment P2's boot
  uses; it stays functional.)
- Settings is already a `SurfaceId` (`useSurfaces.ts:6`) with a shelf
  entry in the `AppChrome` registry (`AppChrome.tsx:185-191`) — but no
  `surface.settings` command exists, so no hotkey and no palette row. Add
  the command (`keys: ["t","T"]`, group with the other surface commands);
  the palette and command index derive from `commands.ts`, so the palette
  updates for free — verify, don't assume.
- The mnemonic mechanism is `mnemonicIndex` on the shelf label (COMMAND→0
  for C, EXPORT→1 for X). The settings tab renders an icon + "Settings"
  label today; give its title the same treatment marking **T**
  (se·T·tings, index 2), styled consistently with the other tabs even
  though the settings tab is visually the odd one out (icon tab). Keymap
  already yields to text-entry targets; `T` is currently unbound —
  confirmed no collision.

**Change.** One small dispatch: three command-table edits + the mnemonic on
the settings title + a keymap test row each. Prove the palette rows appear
and `T`/`]`/`[` fire on the canvas scene (and that `]` works in the
presentation scene if other chrome commands do — match the existing
group's scoping, don't invent new scoping).

## P9 — Spectra's Life slide is a resource hog (landed in prep)

**Pain.** The third Spectra slide taxes the machine: transitions elsewhere
on the canvas — opening and closing slides, rearranging — go slow while it
is mounted, and the reseed is especially rough.

**Grounding.** The cost is the glow, and nothing else. `LifeSlide.draw()`
set `ctx.shadowBlur` and a per-cell `ctx.shadowColor`, then filled ~740
rounded rects — each fill triggering its own Skia shadow pass, unbatchable
because the colour changes per column. Measured in Chrome on this machine
with a forced raster flush (`getImageData` after the frame — without it the
timing only measures command recording, which is what made the cost
invisible):

| Canvas size | live shadow | no shadow | sprite cache |
| --- | --- | --- | --- |
| 848×428 (canvas card) | 128.6 ms | 1.3 ms | 5.1 ms |
| 1512×763 (presentation) | 157.8 ms | 1.5 ms | 8.6 ms |
| 1920×969 (external display) | 160.8 ms | 5.1 ms | 10.9 ms |

At a 110 ms step interval a 128 ms frame never finishes before the next one
is due — the slide was permanently backed up on one thread, which is exactly
the "everything else got slow" symptom. The rule itself is innocent:
`stepLife` measures **0.082 ms** per generation, so the sim was never the
problem. Two aggravators rode along: `pointermove` called a full synchronous
`draw()` per event (uncoalesced, so a drag across the slide queued redraws
faster than they could retire — the "while operating" part of the report),
and the slide drove itself on `setInterval` rather than rAF, so its redraw
landed at an arbitrary point in the browser's frame budget and kept firing in
a background tab. It was the only animated slide in the repo doing either —
`PlasmaSlide`, `BounceSlide`, `AttentionLayer`, and clockwork's `motionHooks`
all use rAF with a `document.hidden` gate.

**Change (already applied — this section is the record, not a ticket).**

- Bake one glow sprite per column colour into an offscreen canvas at
  `measure()` time (identical rounded rect, identical `shadowBlur`/
  `shadowColor`), then blit with `drawImage` per living cell. Rebuilt on
  resize only, ~2 ms. Output is pixel-identical by construction.
- Replace `setInterval` + the reseed `setTimeout` with one rAF loop carrying
  a time accumulator and a hold countdown; repaint at most once per frame,
  clamp long gaps so a resumed tab cannot fast-forward a hundred
  generations. Adopt the deck's `start`/`stop`/`visibilitychange` idiom.
- Coalesce cursor painting through a `requestDraw()` dirty flag; when the
  loop is not running (reduced motion, hidden tab) a one-shot rAF carries the
  paint so a stir still shows immediately.

**Evidence.** Typecheck clean, gate green. Live in the presentation scene at
`?view=presentation&slide=spectra-life`: 60 sampled frames, median 8.3 ms,
max 9.3 ms, **zero frames over 50 ms**, tally advancing (gen 143 → 148
across the sample), no console errors, glow and palette sweep visually
unchanged.

**Tail left deliberately.** The remaining 5–11 ms is fill-rate on ~740
overlapping translucent sprites — fine at a 110 ms step, and cheap to cut
further later (cull to the live bounding box, or drop the sprite margin)
if a slower machine ever asks for it. Not worth doing on spec.

## Out of scope this spec

- O6 (Pages hosting + dist/ untracking) — promoted to the roadmap's Next
  Turn 2026-07-24; may fold in later if this turn runs short.
