---
kind: readme
status: living
updated: 2026-07-25
---
# The Lab

A deck with a dual mandate: every slide is a working **demo** of a UI/UX
experiment, and the deck itself is a **template** for spinning the next one up.
Each slide is a *test bench*: a standardized two-pane A/B frame around a
swappable experiment. The frame is graduated shared code (`webapp/src/slides/`);
the experiment is the slide.

## Anatomy of a test bench

- [../../webapp/src/slides/TestBench.tsx](../../webapp/src/slides/TestBench.tsx)
  — the frame. `TestBenchSlide` renders the two-pane split, the standardized
  **«prefix» Prototype A / B** pane titles (the shared prefix is the
  `titlePrefix` prop), the mirrored center-seam **Settings** tabs (pane A's
  reads bottom-to-top — a true mirror), a small test-bench-owned **Theme** tab
  flush above each Settings tab (the ☾/☀ toggle, one envelope-tab bank with
  Settings; flips THAT pane's own light/dark so A and B can be compared across
  themes at once; panes open light by default so prototype color can be judged
  independent of the app shell — read it with `useTestBenchTheme()`), and the settings
  drawer that opens over the *opposing* pane, titled **«prefix» Prototype «X»
  Settings**. It owns the `S` hotkey (toggle the hovered pane's drawer) and
  `Escape` (close it), both hover-gated and fenced from the app's global
  keymap. `useTestBenchPane()` hands experiment code its pane contract:
  `label`, `titlePrefix`, `tint`, `settingsOpen`, `toggleSettings`,
  `isPointerInside()` (the gate for any hotkey an experiment adds), and
  `settingsTabRef`.
- **Test bench identity** — all frame equipment (seam tab, pane title,
  settings title bar) wears the pane's solid test bench tone; the settings
  panel wears its lighter wash. The two tones are fixed and standardized per
  pane (`TEST_BENCH_TINT_A/B` — A a cool teal, B a violet), so test bench
  chrome never reads as the experiment's UI — even when the experiment IS
  chrome — and A/B read as the same pair across every slide.
- **Settings convention** — compose `TestBenchSettings` › `TestBenchSettingsGroup`
  › `TestBenchSliders` / `TestBenchChoice` / `TestBenchColor`. `TestBenchSettings`
  supplies the titled shell and the copy-to-clipboard action (serializes every
  form control by group + label — no per-slide wiring); the experiment adds
  its own groups. Every control sits in a group whose
  title says what it controls (command-index style: "Drawer motion", "Tail",
  …); discrete swaps are `TestBenchChoice` dropdown rows inside their group. A
  and B use the same groups, top-to-bottom in both panes.
- **The experiments** — everything else, isolated per slide file in explicitly
  named per-pane components (`«Thing»ExperimentA/B`, `«Thing»SettingsA/B`) so
  the swap points are unambiguous:
  - [slides/VisualAttentionSlide.tsx](slides/VisualAttentionSlide.tsx) — the
    attention-field bed (`tla-` styles).
  - [slides/ChromeLabSlide.tsx](slides/ChromeLabSlide.tsx) — the draggable,
    layout-as-data emulation of the app's rail/shelf chrome (`tlc-` styles).
    The `chr-` ChromeSystem primitives plus `chromeLayout` / `chromeDrag` /
    `useChromeDrag` GRADUATED to [src/chrome/](../../webapp/src/chrome/)
    (2026-07-21) — the app's real chrome and this test bench now compose the
    same system; the test bench imports it from there.
  - [slides/SlideCardTreatments.tsx](slides/SlideCardTreatments.tsx) — the
    selected Projection Card reference against a handled, tunable alternate
    treatment (`sct-` styles).
- **One stylesheet per owner, imported by its owner** — the file boundary is
  the encapsulation boundary:
  [../../webapp/src/slides/TestBench.css](../../webapp/src/slides/TestBench.css)
  (`tb-`, imported only by TestBench.tsx),
  [slides/VisualAttentionSlide.css](slides/VisualAttentionSlide.css) (`tla-`),
  [slides/ChromeLabSlide.css](slides/ChromeLabSlide.css) (`tlc-`), and
  [slides/SlideCardTreatments.css](slides/SlideCardTreatments.css) (`sct-`).
  A slide imports its own stylesheet and never adds rules to another's; nothing
  but TestBench.css touches `tb-`.

## Spinning up a new test bench

1. Stamp the skeleton: `npm run new -- slide the-lab "«Your Bench»" --template
   test-bench` (from `webapp/`), or `N` while hovering this deck in the app —
   either lands a registered `«YourBench».tsx` with the experiment/settings
   stubs and appends the id to this deck's shape test in one green step. Then
   grow it against [slides/ChromeLabSlide.tsx](slides/ChromeLabSlide.tsx) as
   the worked example: slide-level tuning state, an
   `ExperimentA`/`ExperimentB` pair, a `SettingsA`/`SettingsB` pair, all
   handed to `<TestBenchSlide slideId=… titlePrefix=… />`.
2. Your experiment's pane root is a full-bleed `position: absolute; inset: 0`
   element inside the frame pane. Create `«YourSlide».css` next to your slide
   file, import it from the slide, and keep every rule under a fresh prefix —
   your styles live only there, and TestBench.css is off-limits.
3. The stamp already registered the slide (index entry, `searchText`, and the
   id in [deck.shape.test.ts](deck.shape.test.ts)); if you hand-rolled
   instead, do those three yourself — row layout and viewport targets derive
   from array order, and the global-search total derives from the registry,
   so nothing in `webapp/src` needs touching. Tighten the stamped
   `searchText` to describe the real experiment.
5. Pane-scoped hotkeys follow the chrome slide's pattern: window listener,
   capture phase, gated on `useTestBenchPane().isPointerInside()`, and
   `preventDefault()` + `stopPropagation()` when claimed so the app's keymap
   (src/app/keymap.ts) never double-answers. Check that file for taken keys —
   the frame already owns `S` and `Escape`.
6. Pointer interactions that must not drag the canvas get `fenceGesture` from
   [src/chrome/interaction.ts](../../webapp/src/chrome/interaction.ts) (graduated there
   with the chrome system).
7. `npm run gate` (from `webapp/`), then eyeball both the canvas scene and the presentation
   scene (`?presentation=the-lab&slide=<id>&view=presentation`).
