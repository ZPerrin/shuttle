---
kind: readme
status: living
updated: 2026-08-07
---
# AGENTS

## Operator Communication

- The operator dictates most messages. Expect transcription artifacts: misspelled or soundalike words ("work tree" for worktree, "Laud" for LOD, "weave" homophone slips), dropped punctuation, and run-on phrasing. Interpret by intent, fill the gaps from project context, and only ask when a plausible reading genuinely can't be picked.

## Agentic Guidelines

- Specs live in `docs/specs/` and plans in `docs/plans/`, named `YYYY-MM-DD-<slug>-spec.md` and `YYYY-MM-DD-<slug>-plan.md` (frontmatter `kind: spec` / `kind: plan`).
- Planning, discovery, and drafting may proceed without approval. For implementation work based on a plan or specification, first create or update a concise Markdown artifact in `docs/plans/` or `docs/specs/` and retain it for operator review; a task brief alone is not sufficient.
- Do not execute a plan or specification until its repository artifact has been presented and the operator explicitly approves execution.
- When a graphical bug resists fixes, stop tooling and ask the operator for the exact repro gesture — the discriminating observation localizes faster than another round of instrumentation.
- Shell-side edits (sed, `git mv`) invalidate the harness Edit tool's read state — re-read a file between shell edits and Edit/Write. BSD sed on this machine: `\b` silently no-ops (use `[^A-Za-z0-9_]` classes), quote-anchored patterns miss compound classNames, and character-class patterns rewrite CSS selector strings — census the exact token set first (`grep -rioE` + `sort -u`) from the repo root (root-level content dirs and test-facing strings carry vocabulary), then run the full gate between sweep batches.
- Vocabulary migrations: two meanings of a word never coexist — vacate the word repo-wide first, then reintroduce it with the new meaning. State-cluster conversions (setter barrage → one atom): census every setter call site and convert compound sites before singles.
- Before moving or deleting code, census dead exports: `grep -rl` each export minus its home file, sorted by consumer count — cheap, and it surfaces both dead code and the true module seams.

## Deck Authoring

- The user-facing deck map is [decks/README.md](decks/README.md). This file keeps the agent operations only.
- Stamp, don't hand-roll: from `webapp/`, run `npm run new -- deck "<name>"` or `npm run new -- slide <deck-id> "<name>"` (`--template blank|test-bench|diagram`, `--brief "..."`). The operator's `N` Create surface uses the same scaffold kit. A stamp writes authored files immediately; git is the durability boundary.
- The stamp is the registration: `deck.meta.json`, `index.ts`, and the colocated `deck.shape.test.ts` land together, and registry/corpus assertions derive from that folder. A new deck should touch only `decks/<id>/` unless the feature itself changes shared code.
- The operator often sketches structure as briefed blanks. `grep -rl "webapp/src/slides/BlankSlide" decks/*/slides/` finds unfilled slides; probe the import path, because a filled default-slug blank may still export a component named `BlankSlide`. Author against the embedded brief, remove the import, and tighten `searchText`.
- Scaffolded slide appends require the three anchors: `// shuttle:scaffold-imports`, `// shuttle:scaffold-slides`, and `// shuttle:scaffold-ids`. Anchored decks accept appends; `drawn-overview` is intentionally unanchored and should not get fake anchors.
- Template lifecycle runs frame -> stamp -> menu -> taxonomy -> demo deck. Add the shared frame in `webapp/src/slides/`, wire `templates.ts` through `planScaffold` with a hostile-brief test, expose it in `CreateSurface`, then add the taxonomy row and demo README. Prove the change by stamping a scratch deck, running the full gate with it present, deleting it, and running the gate again.
- Deck retirement starts with a repo-wide id census (`grep -rn "<id>"`). Then delete the folder, remove the id from `CANVAS_DECK_ORDER` (`webapp/src/decks/registry.ts`) and the anchored list in `webapp/src/scaffold/anchoredDecks.test.ts`, clear README/taxonomy mentions, and run the gate. The colocated shape test dies with the deck.

### Slide Lifecycle Authoring

Every hosted slide receives lifecycle context, but a pure/static slide does not need to consume it. A slide that owns resources or interaction must use the [lifecycle hook](webapp/src/slides/slideLifecycle.tsx) and prove the behavior against the existing [lifecycle tests](webapp/src/slides/slideLifecycle.test.tsx).

Before shipping a resourceful slide, audit each applicable owner:

- animation frames and timers: start only while active; cancel on inactivity and unmount;
- observers: connect only while active; disconnect every observed target during cleanup;
- WebGL or canvas: active instances alone allocate contexts, loops, and GPU resources; release all three safely under StrictMode;
- video or audio: only the active instance may play; pause and guard late promises/events when ownership changes;
- global listeners or shortcuts: bind or respond only for the active owner, then remove them on cleanup;
- pointer or focus work: inactive instances must not react; cancel capture, drags, and disposable interaction state;
- async work: cancel when possible, otherwise token-gate completion so stale results cannot update an inactive or unmounted instance.

Canvas and presentation are separate component instances. Put session/domain state that must survive or agree across them above both hosts; keep scene-local view state and disposable resource state inside each instance.

Shipped references: [DiagramSlide interactions and observers](webapp/src/slides/DiagramSlide.tsx) with [tests](webapp/src/slides/DiagramSlide.test.tsx), [PlasmaSlide rAF/WebGL](decks/spectra/slides/PlasmaSlide.tsx) with [tests](decks/spectra/slides/PlasmaSlide.test.tsx), [ReelSlide video](decks/freight/slides/ReelSlide.tsx) with [tests](decks/freight/slides/ReelSlide.test.tsx), and [ChimeSlide audio](decks/freight/slides/ChimeSlide.tsx) with [tests](decks/freight/slides/ChimeSlide.test.tsx).

## Agentic Validation

- Prototyping and slide iteration happen in the **presentation scene**, not the canvas scene — it is the surface the artifact is meant to be viewed through, so iterate there to match what the operator sees. Address it directly: `?view=presentation&slide=<slideId>` boots straight into it. Reserve the canvas scene for work on the authoring surface itself (organizational and ergonomic chrome — rails, arrangement, navigation, drag). When in doubt for a slide/visual change, present it.
- Visual completion is proven by the taxonomy's evidence loop ([docs/taxonomy.md](docs/taxonomy.md)), not by passing code checks.
- Before verifying against "the running server," identify it: enumerate listening ports, resolve each PID's working directory, and confirm the served checkout matches the branch under edit.
- Prefer DOM and console evidence (`read_page`, targeted JS assertions) over screenshots — screenshots time out while a live canvas animates.
- Run `npm run gate` (from `webapp/`) before pushing.
- Test animated camera math with a controlled `requestAnimationFrame` clock, keep App-level assertions synchronous through the reduced-motion seam, and use stylesheet contract tests for layout and motion invariants jsdom cannot compute.
- For camera and drag behavior, open a fresh addressed state and keep each browser scenario self-contained.

### Getting anywhere by address

| Address | Behavior |
|---|---|
| `?slide=X[&scale=S]` | centers X (fit, or zoom `S`), promotes it to its deck's stack lead so its content mounts |
| `?frame=F` | focuses frame F; implies its slide, same lead-promotion and scale rules |
| `?slide=X&layout=unstacked` | unstacks X's deck, X leads (`layout=stack\|free` also honored) |
| `?view=presentation&slide=X` | boots straight into the presentation scene on X |
| `?x=&y=&scale=` (no slide/frame) | raw viewport restore — operator resume-state |
| unknown/stale id | falls through to the default boot view, never a crash |

Semantic beats coordinates: when `slide=`/`frame=` is present, `x`/`y` are ignored. Coordinate params are the operator's copied resume-state, not something an agent authors. Addresses parse at boot only (see the taxonomy's Canvas Address) — renavigate to change state, don't expect pushState.

`window.__shuttle` (dev-only) is the standing verification readout: `.census()` for one JSON snapshot (scene, active slide/frame/deck, layout mode, mounted slide ids, viewport), `.address()` for the current canonical address string, `.addressFor(id)` for a semantic deep link to any slide/frame id. Use it first; build an ad-hoc in-page probe only for what it doesn't cover.

`window.__shuttleDrawing` (dev-only, mounted with the Excalidraw authoring surface) drives drawing authorship: `.seed(skeleton)`, `.setBindings(map)`, `.save()`, `.getApi()`. `save()` is routed through a ref, so it always calls the current save closure — no re-registration or staleness to work around. Custom elements rendered inside Excalidraw's chrome must set `color: inherit` — the UA default is black and vanishes on the dark editor theme.

- Treat `deck.drawing.json` and `.svg` as one atomic authored pair during cross-worktree integration: name the authoritative source, hash both files before copying, and stop if the destination has uncommitted edits. A regenerated SVG without its matching scene/bindings is not a resolvable merge.
- A CLI-side edit to a deck's `deck.drawing.svg` does NOT appear on a reload of an already-running dev server, unlike a `decks/` scaffold stamp: the static file serves fresh (`/@fs/…?raw` with a cache-buster returns the new bytes, last-modified updated) while the app's imported module and the rendered `data-bound-slides` stay stale for the life of the server, across full navigations. Boot a fresh server to verify a drawing-binding change.
- The Browser pane is Chromium. A **Safari-only** rendering or gesture bug cannot be reproduced or verified here, so do not fix one blind — say so and ask the operator to run the discriminating check. Trackpad input differs by engine: Chrome and Firefox synthesize a pinch as ctrl+wheel, while WebKit emits `gesturestart`/`gesturechange`/`gestureend` that must be BOTH claimed and driven (claiming alone suppresses the ctrl+wheel Safari would otherwise synthesize, killing zoom).
- Evidence-script mechanics: wrap in async IIFEs (top-level `await` fails); synthetic Enter never implicit-submits a form — click the submit control; synthetic keydowns commit only with awaited gaps (~400 ms) between dispatches, even inside one exec.
- The automation pane mounts fresh navigations in a 0×0 window. The address boot defers until the window has size, but any other mount-time measurement (the addressless default framing included) computes degenerate values — take a screenshot after navigating to force sizing, then judge geometry.
- In the hidden Browser pane, CSS animations freeze alongside rAF — the whole animation timeline can stop, so "wait for the transition to settle" waits forever; verify transition-dependent geometry by element-anchored rects and unit-tested math instead. Run `document.getAnimations().forEach(a => a.finish())` before reading layout (infinite animations throw on `finish()`; fall back to `pause()`), and judge WebGL by `gl.isContextLost() === false`, never by context presence. Media playback freezes too: `play()` resolves but `currentTime` never advances — prove a bundled video by seeking and sampling `drawImage` pixel variance, and audio by `readyState`/`duration`.
- The pane backgrounds a non-fronted tab (`document.hidden` flips true between tool calls), so anything gated on visibility pauses mid-verification and JS-side spies see zero frames. For time-decaying visuals, don't race the live decay across tool round-trips: drop a pinned-state harness page into the worktree's `public/` (dev server serves it) that renders the exact shader/animation at fixed parameter values, and judge screenshots of that. Delete the harness at weave.
- `:hover` does not survive the tool-call boundary: a real `computer hover` sets `:hover`, but the tab backgrounds before the next tool call runs, so a follow-up `read_page`/JS probe always reads the element UNHOVERED — and a `:hover`-dependent CSS effect (grow, reveal, gap) never appears in the measurement. Do not try to reproduce a hover-triggered visual bug by hover-then-measure; it will read flush every time. Verify hover CSS by injecting a class that replicates the `:hover` rule and asserting geometry in one exec, or render the hovered state statically in a pinned harness. A hover-, transition-, or mid-animation-timed graphical bug is the case to ask the operator for the exact repro FIRST (which element, at what moment) rather than instrument — the pane cannot hold the state that triggers it.
- Drive gestures as element-dispatched `PointerEvent` sequences, not `computer` coordinate clicks: `el.dispatchEvent(new PointerEvent('pointerdown', {clientX…}))` plus window-dispatched moves/up exercises the full pipeline (capture, projection under canvas zoom, drop resolution, state commit) deterministically at any scale, while coordinate drags miss (screenshot-pixel vs CSS-px is a ~1.25× mismatch, and synthetic hover never sets `:hover`). Anchor coordinates on `getBoundingClientRect`, dispatch on the element, assert via DOM probe.
- StrictMode double-effects exist only in dev, so effects that own resources (GL contexts, observers, listeners) must be verified on the dev surface — exported-artifact checks structurally cannot catch that class of bug.
