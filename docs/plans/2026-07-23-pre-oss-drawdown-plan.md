---
kind: plan
status: superseded
updated: 2026-07-23
---

# Pre-OSS Draw-down — "now" batch plan

Executes batch 1 of [the pre-OSS review](../reviews/2026-07-23-pre-oss-codebase-review.md)'s suggested sequencing: A1–A4, B1, B5 typos, C9, C10, D5 deletions. Orchestrated as eight file-disjoint subagent units dispatched in parallel in this worktree (`feature/pre-oss-drawdown`). The orchestrator owns the full gate, staging, and commits; each unit owns only its scoped files and scoped checks.

Shared rules for every unit:

- Work only in the files your unit names. If the fix genuinely needs another file, report BLOCKED with your diagnosis instead of touching it.
- Do NOT use the browser pane. Verify with targeted `npx vitest run <paths>` and `npx tsc -b` only.
- Before deleting any export, census it: `grep -rn` the symbol across `src/`, `scripts/`, `decks/`, tests (repo root, excluding node_modules) and record the consumer count in your report.
- If a required test or claim is unsatisfiable against the actual code, report BLOCKED — don't force it.
- Final report: files changed, checks run with results, judgment calls made, anything the review got wrong.

## Unit 1 — A1: DiagramSlide layout-space math

File: `src/slides/DiagramSlide.tsx`. `onWheel` (~L144) and `onPanMove` (~L173) mix `getBoundingClientRect()`/raw client deltas with layout-space `fit`/`view` values. Convert screen deltas to layout space by the live scale factor (`bounds.width / clientWidth` style), exactly as `enterAnchor` in the same file already does. Do NOT create a shared module (D3 is a later batch). Behavior at scale 1 must be pixel-identical; cursor-anchored zoom and pan speed must become correct under canvas zoom.

## Unit 2 — A2: DrilldownModal key ownership

Files: `src/slides/DrilldownModal.tsx` (key capture at L45–66) plus the test file holding the existing ArrowRight modal test. Extend the captured set: Space and PageDown → next; Shift+Space and PageUp → prev; Home/End swallowed. Keep the existing text-entry yield. Add one test beside the ArrowRight one proving Space no longer reaches the presentation keymap while the modal is open.

## Unit 3 — A3 + D5(css): token fixes + dead CSS

Files: `src/styles/global.css`, the tokens module (`tokens.ts` / dark tokens) and its contract test if it needs a fixture update.
- `global.css:673` `.search-palette-empty` uses nonexistent `--shuttle-space-5` (scale is 1,2,3,4,6,8,12) so padding drops to 0 — pick the nearest real token to the evident intent and say which you chose.
- `--shuttle-color-danger` (used ~`global.css:920`) is defined nowhere and lives on its fallback. Promote it into the token definitions with light + dark variants (light = current fallback value; choose a dark variant consistent with the existing dark palette) so the globalCss contract test enforces it.
- Delete dead CSS blocks `.app-primary` and `.app-command-button` (~40 lines, retired top-bar leftovers) after a census shows no code/test references.

## Unit 4 — A4: `__shuttleDrawing.save` stale closure

Files: `src/drawing/DrawingSurface.tsx` (L415–428), `AGENTS.md`. The dev probe re-registers on every `save` identity change and held references close over stale bindings. Apply the ref pattern the file already uses elsewhere: `saveRef.current = save`, register the probe once with `() => saveRef.current()`. Then shrink the AGENTS.md `window.__shuttleDrawing` paragraph's stale-closure workaround prose to a single sentence (keep the API listing and the `color: inherit` note — those remain true).

## Unit 5 — B1 + B5: license, package metadata, README typos

Files: `LICENSE` (new), `package.json`, `README.md`.
- Add an MIT LICENSE, copyright 2026 Zebulon Perrin. (Flagged for operator confirmation at review — MIT is the default assumption, not a ruling.)
- `package.json`: add `license: "MIT"`, a one-line `description` (grep README's tagline), `repository` (from `git remote -v`; if no remote, omit and note it), `author`, `engines` (match the Node major the repo actually uses — check `.nvmrc`/CI/docs, else `">=20"`). Keep `private: true`. Set `version` to `0.1.0`.
- README typos only: "authored an organized" → "authored and organized"; "a a single html file" → "a single html file". Community files and frontmatter rendering are out of scope.

## Unit 6 — C9: collapse SlideRenderer

Files: `src/renderers/` (`SlideRenderer` pass-through and its consumer). SlideRenderer is a 47-line prop-for-prop pass-through with one consumer and one implementation (`DomSlideRenderer`). Census consumers, point them at `DomSlideRenderer` directly, delete the pass-through. Keep test coverage green; rename references consistently.

## Unit 7 — C10: one keybinding table (+ dead `getCommandById`)

Files: `keymap.ts`, `commands.ts` (locate under `src/`), and any consumer reading display shortcut strings. Today keymap hard-codes key→command and commands.ts repeats the bindings as display strings with nothing checking agreement. Build a single table of `{id, label, group, keys, displayShortcut}` and derive both the runtime keymap and the display strings from it. Preserve every existing binding exactly (census both files first and diff the derived output against the old values — ideally as a test). Also: `getCommandById` is reported dead — census, and delete if confirmed.

## Unit 8 — D5: dead code and export-surface pruning

Files: wherever the census leads, EXCEPT `global.css` (Unit 3), `commands.ts`/`keymap.ts` (Unit 7), and Units 1–6's files. Per AGENTS.md discipline, census every symbol before touching it. Reported items:
- Truly dead: `FLIGHT_EASING_CSS`.
- Dead in production: `zoomToScale`, `flyToScale`, `FLIGHT_DURATION_MS`, `appendFrameToRoute`, `moveFrameInRoute` (taxonomy-retired route commands), `resolveActiveDeckId`, `arrangeSlidesAsDeckRows`, `spawnRunner`.
- `rectBoundaryPoint` is test-only because `chainEdges` re-implements it inline — recompose `chainEdges` to call it (keep the symbol, delete the inline copy).
- AppChrome's bank-rail render branch is unreachable from the all-strip default — drop it and normalize stored `"bank"` rail state to strip on read.
- Dead import `parseCanvasAddress` in `CanvasScene.tsx`; write-only field `CanvasSceneAddress.deckId`.
- Un-export symbols whose census shows only same-module/test consumption (list each in your report).
If a "dead" symbol turns out live, keep it and say so — the review is a claim, not a verdict.

## Integration

Orchestrator after all units land: full `npm run gate`, spot-verification of the riskiest diffs (A1 math, C10 derivation, D5 deletions), one adversarial review pass over the combined diff, then staged commits.

# Wave 2 — pre-release gate + single-pass sweeps

Batch 1 (Units 1–8) landed as commits 6257602..40d68f8. Wave 2 runs the review's pre-release-gate items the operator hasn't reserved (B3 docs/CI half, B4) plus the D-section sweeps that don't collide with the deferred structural refactors. B2 (dist history rewrite) is an operator decision — untouched. D1 (vocabulary) and C7 (endpoint kit) are wave 3. Same shared rules as above; the orchestrator has already installed biome and the audit overrides, so no unit runs npm install.

## Unit 9 — B3 remainder + B4: SECURITY, README note, biome, CI

Files: `SECURITY.md` (new), `README.md`, `biome.json` (new), `package.json` (scripts only), `.github/workflows/` (new).
- SECURITY.md: document the dev-only posture — remaining advisories (now zero after overrides) lived in the dev-only Excalidraw chain; shipped artifacts and app builds don't include it (DEV fold). Short, factual.
- README: note that Excalidraw's vendored radix peer-pins React ≤18 against our React 19 — fine under npm defaults, fails under strict-peer setups.
- Biome (already installed): minimal config, lint only where the codebase is already clean or trivially fixable — tune rules until `npx biome check` passes without rewriting the codebase (prefer disabling a noisy rule over a 500-file diff; formatter off or configured to match existing style — do NOT reformat the repo). Wire into the `gate` script.
- `.github/workflows/ci.yml`: minimal — checkout, setup-node 20 with npm cache, `npm ci`, `npm run gate`.

## Unit 10 — D2: hardcoded light-theme literals in global.css

Files: `src/styles/global.css` (+ contract test if it pins values). 18× `rgba(41,98,255,…)` (light accent) and 25× `rgba(21,23,31,…)` (light ink) as raw values in focus outlines, drag borders, route strokes, kbd chips — dark theme swaps accent to teal but these stay blue. Replace with `color-mix(… var(--shuttle-color-accent) …)` / ink-token equivalents, following the patterns the sheet already demonstrates. Census the exact literal set first (grep -o + sort -u) per AGENTS.md sed discipline; preserve each alpha. Report the census and any literal you left (with why).

## Unit 11 — D3: micro-helper dedup into a leaf module

Files: new `src/lib/dom.ts` (dependency-free leaf) + the duplicate sites: `isTextEntryTarget` ×3 (`src/app/keymap.ts`, `src/slides/DrilldownModal.tsx`, `src/chrome/ChromeSystem.tsx` — load-bearing for key ownership; reconcile any drift between the three toward the strictest), reduced-motion predicate ×2 (two names), stopPropagation helper ×3, `DRAG_START_THRESHOLD = 4` ×2 (comment-synced), center-of-rect ×4, and promote `clientPointInLayout`/`descendantRectInLayout` from `src/chrome/interaction.ts`. Census each first; keep call-site behavior identical; leave `DiagramSlide.tsx` alone (fresh A1 fix, don't churn it).

## Unit 12 — D4: derived constants instead of eyeballed ones

Files: wherever the constants live (`src/canvas/*`, `src/scenes/CanvasScene.tsx`, RouteGraph). Per review D4: derive `CHAIN_TETHER_RADIUS` from `CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP` with a test pinning `row pitch < tether < stack stride`; derive `APP_CHROME_SAFE_AREA` and the search-drawer 480/720 literals from one named constant matching the drawer's `min(30rem, 60vw)`; RouteGraph `rx={28}` → `tokens.radius.slide` (the file already parses tokens); replace `viewportTargetForSlideFrame`'s unused `padding = 32` default with named `FRAME_FIT_PADDING` constants matching the actual 64/72 call sites. Each independently landable — if one resists, report it and land the rest.

## Unit 13 — D6: CSS token-contract hardening

Files: `src/chrome/ChromeSystem.css`, `chromeCss.test.ts`. Fix fallback↔root disagreements (`--chr-hover-lift` 3px vs 1px fallback, `--chr-grip-size` 22px vs 14px — census all `var(--chr-*, fallback)` sites for others); add a test case asserting every fallback equals its `:root` value; make the strip-drawer open rule's `translateX(0)`-resets-Y trick explicit (`transform: none`); hoist the duplicated `top: 30% / 0.3` side-rail offset into one token.

## Unit 14 — D7: slide authoring surface, pre-freeze (types only)

Files: the slide/deck type modules and the aria-label consumer. Add optional `label?: string` to `SlideDefinition`, used for the slide's `aria-label` when present (today the label is the slide id — a UUID for minted slides). Decide `SlideComponentProps`: advertised but undemonstrated — if zero consumers, delete; if it's the documented authoring convention, demonstrate it in one deck slide's typing. Add `AuthoredSlide` alias (`Omit<…, "deckId">`) so composition-injection is type-checked rather than commented, and adopt it where deck definitions are typed. `exportClient.ts` is explicitly OUT of scope (wave 3). Flag every judgment call.

# Wave 3 — cross-cutting passes

Waves 1–2 landed (through the D7 freeze commit). Wave 3 runs the two passes that needed quiet files: C7 (endpoint kit) and D1 (vocabulary). Two units, disjoint scopes (src/build + persistence vs. the canvas/scenes/present vocabulary sites + docs/taxonomy.md). Same shared rules.

## Unit 15 — C7: dev-endpoint kit + wire-contract modules

Files: `src/build/*` (new `devEndpointKit.ts`, the three dev plugins), `src/persistence/exportClient.ts`, per-subsystem wire modules as needed. Per review C7:
- Build `src/build/devEndpointKit.ts`: `isValidDeckId` (single home of `DECK_ID_PATTERN`, declared 4× today), `readJsonBody` (body accumulation with a size cap — bodies are unbounded today), `jsonPostEndpoint` (method gate → content-type guard → parse → resolve → write → refresh → 204 ceremony, 5 near-copies today), `resolveDeckDir` (single home of the never-scaffold invariant), shared `isRecord` (5× today). The security-relevant parts (id gate, never-scaffold, content-type CSRF gate) must remain byte-equivalent in behavior — they exist to not drift.
- Adopt the drawing subsystem's pattern as law: one browser-safe module per subsystem holding endpoint constant + wire types, imported by BOTH plugin and client — kill the duplicate/unused endpoint constants and exportClient's four hardcoded URLs.
- Add an in-flight guard to the export-run endpoint (concurrent POSTs currently overlap `vite build`s into the same outDir).
- While in exportClient.ts (review D7 tail): unify its four failure conventions to the file's dominant one and route the unvalidated cast through `parseExportSettings`.
- Existing plugin tests are the harness; extend them for the kit (size cap, invalid id, wrong content-type, in-flight guard).

## Unit 16 — D1: vocabulary sweep (taxonomy is law)

Files: the rename sites across `src/`, plus `docs/taxonomy.md`. Read the taxonomy FIRST; follow AGENTS.md migration discipline (census each token repo-wide with grep -rioE from the root before touching it; two meanings of a word never coexist; convert compound sites before singles). Items:
- `focusViewportTarget` → the taxonomy's documented `viewportForTarget` (the taxonomy row flags "camera target" as a rename candidate — fold the row's resolution in).
- `carouselSlideIdsFromLead`/`carouselDepthForSlide`: "carousel" is invented vocabulary for stack-lead ordering — rename to stack-lead terms consistent with the taxonomy's registered vocabulary.
- `DeckArrangement "stack"` → `"column"` (the DeckLayoutMode "stack" = overlap meaning stays; the word must mean one thing). Census persisted arrangement values and address params: stored/addressed `"stack"` arrangements must normalize to `"column"` on read so operator resume-state and old URLs never break.
- `presentationStops`/`#stop-<id>`: register **Stop** in docs/taxonomy.md as the artifact-navigation term (the review judges it a decent term); keep code names aligned with it. Flag the registration for operator review.
- Taxonomy's App Chrome row says `src/chrome/` but `AppChrome.tsx` lives in `src/app/` — fix the row to document reality (no file move); flag for operator.
- Update every doc/test string the census surfaces; root-level content dirs and test-facing strings carry vocabulary (AGENTS.md).

# Wave 4 — mop-up

Waves 1–3 landed. Wave 4 clears the review's remaining small items plus the leftovers earlier units correctly declined as out-of-scope. Three units, file-disjoint. Same shared rules; gate includes biome.

## Unit 17 — D8: deck authoring ergonomics

Files: `decks/*/index.ts`, `decks/README.md`, `src/decks/` (helper homes), `scripts/export-deck.mjs`, `src/build/exportConfig.ts` + the plugins ONLY for the path-template hoist. Per review D8:
- Five of six `decks/*/index.ts` end in the same ~20-line positioning/targets/route coda — add `rowDeckContent(definitions)` sugar in `src/decks/` and adopt it in those decks (byte-equivalent output; the sixth deck keeps its bespoke shape).
- Shared `expectCanonicalDeckShape` test helper (per-deck shape tests are near-clones); add the missing `drawn-overview` registration test.
- Hoist the triplicated `"clockwork"` fallback and the `dist/decks/<id>/index.html` path template shared by `scripts/export-deck.mjs`/`exportConfig`/plugins into one home; validate deck id at script entry (reuse `isValidDeckId` from the endpoint kit if importable from the script's context).
- Lead `decks/README.md` with the helper.

## Unit 18 — F2/F3: test hygiene

Files: `src/canvas/motionCurves.test.ts` (new), `vitest.setup.ts`, `src/canvas/viewport.test.ts`.
- Table test for `motionCurves.ts`'s Newton–Raphson solver (sample inputs → expected outputs, monotonicity, endpoints).
- Stub `HTMLCanvasElement.getContext` in `vitest.setup.ts` to silence the repeated jsdom warnings (return null or a minimal stub — whichever kills the warning without changing test behavior).
- Remove `viewport.test.ts`'s `MIN_SCALE === 0.1`-style literal pins (implementation pins with no behavioral content) — keep any behavioral assertions around them.

## Unit 19 — dedup leftovers

Files: `src/persistence/layoutSidecar.ts`, `exportSidecar.ts`, `deckWriteBack.ts`, `src/drawing/drawingSidecar.ts`, `src/canvas/{useCanvasGestures,useSlideDrag,chainGeometry,RouteGraph,Canvas,projection}.ts(x)`, `src/decks/canvasScene.ts`, `src/canvas/motion.ts`, `src/app/AppChrome.tsx`, `src/lib/dom.ts`. Flagged by earlier units:
- `isRecord` ×4 remaining copies (layoutSidecar, exportSidecar, deckWriteBack, drawingSidecar) → import from ONE browser-safe home (NOT the node-side devEndpointKit — pick/create a browser-safe leaf, e.g. `src/lib/` — and have the kit's copy stay node-side or re-import as fits the project graphs; keep tsconfig project boundaries compiling).
- `DECK_LAYOUT_ENDPOINT` declared in both `deckLayoutDevPlugin.ts` and `deckWriteBack.ts` — create the layout subsystem's browser-safe wire module (the pattern C7 established) and import it from both; remove the NOTE comment left in the plugin.
- `DRAG_START_THRESHOLD = 4` ×2 (useCanvasGestures, useSlideDrag) and center-of-rect ×4 + projection's inline ×3 → shared home (`src/lib/dom.ts` for rect math or a canvas-local leaf, follow the import-graph grain).
- `reducedMotionActive` in `src/canvas/motion.ts` — third reduced-motion copy; consolidate onto `prefersReducedMotion` from `src/lib/dom.ts` (keep the local name if call sites are many).
- `AppChrome.tsx`: `panelId` field on `AppChromeItemDef` is populated but unread since the bank branch fell — census and delete the field if truly unread.

# Wave 5 — packaging tail + structural openers

Waves 1–4 landed. Wave 5 takes the review's remaining S items and the two structural steps it marks as standalone/self-contained, leaving C1/C2/C3/C5/C8 (the deep CanvasScene/state work) for operator-validated sessions. Three units, file-disjoint.

## Unit 20 — B5 tail + B6: community files, auto-save fold

Files: `CONTRIBUTING.md` (new), `CODE_OF_CONDUCT.md` (new), `src/app/SettingsDrawer.tsx`.
- CONTRIBUTING.md: short and real — dev setup (npm i, npm run dev), the gate (`npm run gate` = tsc + biome + vitest), how decks work (point at decks/README), the docs set (charter/taxonomy/roadmap), PR expectations. Match the repo's plain, terse voice; no boilerplate walls.
- CODE_OF_CONDUCT.md: Contributor Covenant 2.1, contact = the repository owner via GitHub issues (no email invented).
- B6: the "Auto save" checkbox in SettingsDrawer is an inert placeholder — DEV-fold it (`import.meta.env.DEV`) so public builds don't advertise a control that does nothing; keep it visible in dev. If a `persistStatus` wire-up is genuinely ≤10 lines, you may do that instead — say which you chose and why.

## Unit 21 — C4: extract the drag-outcome state machine

Files: `src/canvas/Canvas.tsx`, new `src/canvas/dragPreview.ts` + `dragPreview.test.ts`. Per review C4: ~200 of Canvas's 463 lines (`classifyDrag`, the preview memo) are pure reorder/orphan/insert/free decision logic written as closures behind a suppressed exhaustive-deps lint, with no direct unit tests. Extract pure `dragPreview.ts` taking `{slides, drag, routedSlideIds, framedSlideIds, layoutModeForSlide}`-shaped inputs; the lint suppression must disappear; give each outcome mode (reorder, orphan, insert, free) a direct unit pin. App-level drag tests are the harness — they must pass unchanged. Use the shared `centerOfRect`/`DRAG_START_THRESHOLD` from src/lib/dom (landed this branch).

## Unit 22 — C6 step 1: chromeTypes extraction

Files: `src/chrome/ChromeSystem.tsx`, new `src/chrome/chromeTypes.ts`, `src/chrome/chromeLayout.ts`, `src/chrome/chromeDrag.ts` (+ any other module type-importing from the component file). Per review C6, the pure modules import types FROM the component file — an inversion. Extract the shared types into `chromeTypes.ts`; `ChromeSystem.tsx` re-exports them so no consumer import breaks; `chromeLayout.ts`/`chromeDrag.ts` import from `chromeTypes.ts`. Types only — do NOT start the component split (that's a later session). Zero behavior change; tsc is the main proof, plus the chrome test files.

# Wave 6 — independent structurals

C5 and C8 are the two structural refactors independent of the C1 CanvasScene decomposition. Two units, disjoint (src/canvas layout modules vs src/drawing). Same shared rules.

## Unit 23 — C5: split deckLayout.ts along the taxonomy's seam

Files: `src/canvas/deckLayout.ts` (+ new `deckArrangement.ts`), their tests, and the import sites. Per review C5:
- Three concepts in one 451-line file: slide minting (`createSlideAtPoint`), per-deck layout, whole-canvas arrangement. Split into `deckLayout.ts` (per-deck) and `deckArrangement.ts` (whole-canvas); fold `createSlideAtPoint` into its caller (census who calls it — if exactly one home, inline there; if several, keep it but say so).
- Column layout has two accidental implementations (`arrangeSlidesAsDeckStacks` vs `arrangeDecksOnCanvas({arrangement:"column"})` — note the arrangement value was renamed from "stack" to "column" this branch) differing only in deck ordering — route the column path through ONE implementation, preserving each call site's current output exactly (add/adjust tests pinning both orderings before merging the paths).
- The "is this the composed scene?" inference (`slides.some(s => s.deckId)`) lives in two files with a `"__single-deck__"` sentinel — replace with an explicit scene flag passed by the callers; make mixed decked/deckless sets behave deliberately (document which behavior you pinned).
- Import-graph: keep the module browser-side; respect existing consumers (registry, CanvasScene, canvasScene composer, rowDeckContent).

## Unit 24 — C8: split DrawingSurface.tsx

Files: `src/drawing/DrawingSurface.tsx` (+ new `bindingsOps.ts`, `anchorMath.ts`, `BindingsSidebar.tsx`), tests. Per review C8:
- Extract pure bindings ops (`toggleBinding`/`moveBinding`/… — the order-sensitive logic that shipped scrambled once) into `bindingsOps.ts` with direct unit tests pinning the order semantics.
- Extract the svg↔scene anchor math (an inverse pair written out twice) into `anchorMath.ts`; property-test the inverses (roundtrip on sampled values).
- Extract presentational `BindingsSidebar` component; `DrawingSurface.tsx` drops to glue (~300 lines target, not a hard number).
- Preserve the dev-probe contract exactly (`window.__shuttleDrawing` — seed/setBindings/save/getApi, the once-registered ref-routed save from A4 this branch) and the `color: inherit` rule for custom elements in Excalidraw chrome (AGENTS.md documents both).
