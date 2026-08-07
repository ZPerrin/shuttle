---
kind: readme
status: living
updated: 2026-08-07
---
# AGENTS

## Operator Communication

- The operator dictates most messages. Resolve transcription artifacts from project context; ask only when no plausible reading survives.

## Agentic Guidelines

- Specs live in `docs/specs/` and plans in `docs/plans/`, named `YYYY-MM-DD-<slug>-spec.md` and `YYYY-MM-DD-<slug>-plan.md` (frontmatter `kind: spec` / `kind: plan`).
- Planning, discovery, and drafting may proceed without approval. Before plan- or spec-based implementation, create or update the retained repository artifact (a task brief is insufficient), present it, and obtain explicit operator approval. Do not execute before approval.
- When a graphical bug resists fixes, stop tooling and ask the operator for the exact repro gesture — the discriminating observation localizes faster than another round of instrumentation.
- Re-read after shell-side edits (`sed`, `git mv`) before Edit/Write. Before a bulk vocabulary sweep, census exact tokens from the repo root; BSD sed `\b` no-ops, and broad patterns can hit CSS selectors and test strings. Run the full gate between batches.
- Vocabulary migrations: two meanings of a word never coexist — vacate the word repo-wide first, then reintroduce it with the new meaning. State-cluster conversions (setter barrage → one atom): census every setter call site and convert compound sites before singles.
- Before moving or deleting code, census dead exports: `grep -rl` each export minus its home file, sorted by consumer count — cheap, and it surfaces both dead code and the true module seams.

## Deck Authoring

- Use the [deck authoring map](decks/README.md) for surfaces and CLI syntax. Stamp decks and slides through that shared scaffold; do not hand-roll them. A stamp writes immediately, and git is the durability boundary.
- The stamp registers `deck.meta.json`, `index.ts`, and the colocated shape test together. A new deck should touch only `decks/<id>/` unless the feature changes shared code.
- The operator often sketches structure as briefed blanks. `grep -rl "webapp/src/slides/BlankSlide" decks/*/slides/` finds unfilled slides; probe the import path, because a filled default-slug blank may still export a component named `BlankSlide`. Author against the embedded brief, remove the import, and tighten `searchText`.
- Scaffolded slide appends require the three anchors: `// shuttle:scaffold-imports`, `// shuttle:scaffold-slides`, and `// shuttle:scaffold-ids`. Anchored decks accept appends; `drawn-overview` is intentionally unanchored and should not get fake anchors.
- Template changes run frame -> stamp -> menu -> taxonomy -> demo. Prove them by stamping a scratch deck and running the gate both before and after deleting it.
- Before retiring a deck, census its id repo-wide; then remove the folder, explicit order/anchor rosters, and README/taxonomy mentions before running the gate.

### Slide Lifecycle Authoring

Every hosted slide receives lifecycle context, but a pure/static slide need not consume it. A slide that owns resources or interaction must use the [lifecycle hook](webapp/src/slides/slideLifecycle.tsx) and prove the behavior against the existing [lifecycle tests](webapp/src/slides/slideLifecycle.test.tsx).

Before shipping a resourceful slide, audit each applicable owner:

- animation frames/timers — active only; cancel on inactivity and unmount;
- observers — connect only while active; disconnect every target on cleanup;
- WebGL/canvas — allocate contexts, loops, and GPU resources only while active; release them safely under StrictMode;
- video/audio — only the active instance may play; pause and guard late promises/events on transfer;
- global listeners/shortcuts — bind or respond only for the active owner; remove on cleanup;
- pointer/focus — inactive instances must not react; clear capture, drags, and disposable interaction state;
- async work — cancel when possible; otherwise token-gate stale completion after inactivity or unmount.

Canvas and presentation are separate component instances. Put session/domain state that must survive or agree across them above both hosts; keep scene-local view state and disposable resource state inside each instance.

Shipped references: [DiagramSlide interactions and observers](webapp/src/slides/DiagramSlide.tsx) with [tests](webapp/src/slides/DiagramSlide.test.tsx), [PlasmaSlide rAF/WebGL](decks/spectra/slides/PlasmaSlide.tsx) with [tests](decks/spectra/slides/PlasmaSlide.test.tsx), [ReelSlide video](decks/freight/slides/ReelSlide.tsx) with [tests](decks/freight/slides/ReelSlide.test.tsx), and [ChimeSlide audio](decks/freight/slides/ChimeSlide.tsx) with [tests](decks/freight/slides/ChimeSlide.test.tsx).

## Agentic Validation

- Verify slide and visual changes in the addressed Presentation Scene; use the Canvas Scene only for authoring chrome, layout, navigation, or drag. Follow the taxonomy's [pilot actions and evidence loop](docs/taxonomy.md#pilot-actions).
- Before using a running server, resolve its listening PID and working directory to the checkout under edit. Prefer DOM/console evidence to screenshots, and run `npm run gate` from `webapp/` before pushing.
- Canvas Address and Probe behavior live in the [taxonomy](docs/taxonomy.md#taxonomy). Addresses parse at boot, so renavigate between scenarios; use the dev probe before inventing another readout.
- Test animated camera math with a controlled rAF clock, keep App assertions synchronous through reduced motion, and use stylesheet contract tests for invariants jsdom cannot compute. Open a fresh addressed state for each camera or drag scenario.
- Diagram authorship uses `window.__shuttleDrawing`. Treat `deck.drawing.json` and `.svg` as one atomic authored pair; stop if the destination is dirty, and boot a fresh server after a CLI-side SVG change. Excalidraw custom elements must inherit color.
- The Browser pane is Chromium. Ask the operator to verify Safari-only behavior; WebKit pinch requires handling its gesture events, not only the ctrl-wheel fallback.
- Automation navigations begin at 0×0, and backgrounding freezes rAF, CSS/media timelines, and hover across calls. Force sizing before geometry; use DOM invariants or a fixed-state `public/` harness for timed/hover states, then delete the harness at weave. Ask for the exact repro before chasing a hover-, transition-, or mid-animation-only bug.
- Drive gestures with element-dispatched `PointerEvent` sequences anchored on `getBoundingClientRect`, not screenshot coordinates. Synthetic Enter does not submit; click the control, and leave an awaited gap between synthetic keydowns.
- Verify lifecycle resources on the dev StrictMode surface; exported artifacts cannot expose double-effect leaks.
