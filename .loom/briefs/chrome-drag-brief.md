# Brief: draggable chrome tabs on the Chrome Treatment bench

Slide: `decks/the-lab/slides/ChromeLabSlide.tsx` (deck `the-lab`, slide id `the-lab-chrome`).
Goal: every tab on the bench chrome (shelf lips, control tabs, the cluster) becomes
draggable by a grip affordance; dropping near a pane edge gloms the tab onto that
edge — joining an existing rail's run when close to it, docking as a new detached
rail on the same edge when not — and a drop nowhere near an edge snaps the tab
back home. Chrome layout becomes per-pane data (bench-lifetime state; reinitialized
on slide remount). Both panes get identical behavior and initial layout; thresholds
are settings-drawer sliders.

Read first: `decks/the-lab/slides/ChromeSystem.tsx` + `.css` (the primitives),
`ChromeLabSlide.tsx` + `.css` (the consumer), `interaction.ts` (+ its test; the
canvas-zoom projection helpers — ALL drag math runs in pane layout coordinates via
`clientPointInLayout` / `descendantRectInLayout`), `Bench.tsx` (the seam drag is
the working pointer-capture + `fenceGesture` gesture template).

Gate: `npm run gate` (tsc + vitest). Orchestrator owns the full gate and commits;
each unit runs it before reporting done. If a requirement turns out unsatisfiable,
report BLOCKED with a diagnosis — do not force it.

## Unit 1 — layout as data (owns: ChromeLabSlide.tsx/.css, ChromeSystem.tsx/.css, new chromeLayout.ts + test)

New `decks/the-lab/slides/chromeLayout.ts`:

```ts
export type ChromeRailSpec = {
  id: string;
  edge: ChromeEdge;
  mode: ChromeRailMode;           // "bank" | "strip"
  /** 0..1 fraction along the edge (left→right, top→bottom); null = the edge's
   *  current default position (bottom bank flush inline, side strip top 30%). */
  offset: number | null;
  itemIds: string[];
};
export type ChromeLayoutState = { rails: ChromeRailSpec[] };
export function initialChromeLayout(): ChromeLayoutState;
/** Pure movers — return a NEW state; never mutate. */
export type MoveTarget =
  | { kind: "join"; railId: string; index: number }
  | { kind: "dock"; edge: ChromeEdge; offset: number };
export function moveItem(layout: ChromeLayoutState, itemId: string, target: MoveTarget): ChromeLayoutState;
```

`moveItem` rules: remove the item from its source rail; a rail left empty is
deleted; `join` inserts at index (adjust the index when source === target and the
removal shifts it); `dock` creates a fresh single-item rail on that edge at that
offset, inheriting the SOURCE rail's mode. Unit-test these movers in
`chromeLayout.test.ts` (vitest, plain functions — mirror `interaction.test.ts` style).

Initial layout (both panes, matching today's consolidated variant exactly):
- `left-strip`: edge left, mode strip, offset 0.3, items `["settings", "arrange"]`
- `bottom-bank`: edge bottom, mode bank, offset null, items `["command", "dock", "cluster"]`

ChromeLabSlide refactor:
- Replace the `variant` machinery: prune the retired `standard` branches entirely
  (right strip, PINS drawer, top command rail, `ChromeVariant`, the A/B experiment
  split collapses to one layout-driven component). Both panes render from their own
  `ChromeLayoutState` React state (per-pane `useState` — bench-lifetime, resets on
  remount, same as `splitPct` in Bench.tsx).
- Build an edge-agnostic ITEM REGISTRY keyed by id (`settings`, `arrange`,
  `command`, `dock`, `cluster`): kind shelf|control, label, icon, hotkey,
  panelLabel, panel/content render — everything ChromeShelf / ChromeStripItem /
  ChromeControlTab need EXCEPT edge, which the rail supplies at render time.
- A renderer maps `layout.rails` → `ChromeStripRail` (strip) or `ChromeBankRail`
  with generated `ChromeShelf`/`ChromeControlTab` children (bank), passing each
  rail's edge through. Shared surface state (one open at a time), hotkeys, theme
  all stay as they are.
- Rail offset: extend the rail primitives to accept an optional offset fraction.
  In `ChromeSystem.css`, an offset rail positions via an inline `--chr-rail-offset`
  (side edges: `top: calc(var(--chr-rail-offset) * 100%)`; top/bottom:
  `left: calc(...)` with `inset-inline: auto`); null keeps today's defaults.
  Keep the existing left-rail 30% default intact for non-offset callers.
- Behavior must be visually identical to today's consolidated panes at the initial
  state. Full gate green.

## Unit 2 — pure snap geometry (owns: NEW decks/the-lab/slides/chromeDrag.ts + chromeDrag.test.ts, nothing else)

Pure functions only, no React, no DOM. Import `LayoutRect` from `./interaction`
and `ChromeEdge` from `./ChromeSystem` (type-only).

```ts
export type DragThresholds = { edgeSnapPx: number; joinGapPx: number };
export type RailGeometry = {
  id: string;
  edge: ChromeEdge;
  rect: LayoutRect;          // the rail's tab-run bounding box, pane layout coords
  itemRects: LayoutRect[];   // each item's lip tab, in rail order
};
export type PaneSize = { width: number; height: number };
export type DropVerdict =
  | { kind: "join"; railId: string; index: number }
  | { kind: "dock"; edge: ChromeEdge; offset: number }   // 0..1 along-edge fraction
  | { kind: "none" };
export function resolveDrop(
  point: { x: number; y: number },
  pane: PaneSize,
  rails: RailGeometry[],
  thresholds: DragThresholds,
): DropVerdict;
```

Rules:
- Edge test: distance from point to each pane edge; nearest edge wins; > edgeSnapPx
  from every edge → `none`.
- Join test: among rails ON the winning edge, if the point falls within the rail's
  rect expanded by joinGapPx on every side → `join` that rail; insertion index by
  comparing the point's along-edge coordinate against item midpoints (index 0 =
  before the first item, length = after the last). Nearest such rail wins if two
  qualify.
- Otherwise → `dock` on that edge; offset = the point's along-edge fraction
  (x/width for top/bottom, y/height for left/right), clamped to [0, 1].
- Along-edge axis: horizontal for top/bottom, vertical for left/right.

Test thoroughly (corners pick the nearer edge; join vs dock boundary; insertion
indices including before-first/after-last; offset clamping; empty rails list).
Style-match `interaction.test.ts`. Run `npx vitest run decks/the-lab/slides/chromeDrag.test.ts`
plus `npm run gate` before reporting.

## Unit 3 — gesture, ghost, affordance, settings (after units 1+2; owns ChromeSystem.tsx/.css, ChromeLabSlide.tsx/.css, decks/the-lab/index.ts searchText)

- Grip affordance: every tab (shelf lip, control tab, cluster) grows a small
  hover-revealed grip nub (`chr-grip`, dot-matrix, at the tab's along-edge leading
  end, thickness axis full) — the visible nod that tabs are draggable. Pointer down
  on the grip starts a drag (fence + `setPointerCapture`); clicks elsewhere on the
  tab keep toggling. Stamp each lip tab `data-chrome-item="<id>"` so rails can be
  measured per item.
- Drag controller (a hook in ChromeLabSlide or a sibling file): on grip-down,
  close any open surface, measure the pane and every rail/item via
  `descendantRectInLayout` into `RailGeometry[]` (once, at drag start); on move,
  project the pointer with `clientPointInLayout` and `resolveDrop`; on up, apply
  `join`/`dock` verdicts through `moveItem`, or on `none` animate a snap-back to
  the origin rect over the tuned duration, then clear. Escape cancels (restore, no
  move). Guard: a drag that resolves to the item's current slot is a no-op.
- Ghost: while dragging, a floating simplified tab (reuse the `chr-tab` skin,
  `data-ghost`, tuned opacity, pane-absolute in layout coords) follows the pointer;
  the source tab dims via `data-dragging`.
- Drop preview: `join` → an inert spacer tab (the existing `chr-tab-spacer`) shown
  at the insertion index in the target rail; `dock` → a faint edge outline
  (`chr-drop-hint`) at the prospective rail position; `none` → nothing.
- Settings: a new "Drag & snap" `BenchSettingsGroup` in BOTH panes' drawers, wired
  into `Tuning`: `edge snap px` (8–120, default 48), `join gap px` (8–200, default
  64), `snap back ms` (0–600, default 200), `ghost opacity` (0.3–1 step 0.05,
  default 0.85).
- Add drag vocabulary to the slide's `searchText` in `decks/the-lab/index.ts`
  (drag, reorder, snap, glom, grip, dock, detach).
- Full gate green before reporting.

## Unit 4 — join by proximity-to-items, merge=strip, merge treatment (operator feedback round)

Three changes, one agent, all in decks/the-lab/slides/ unless noted.

**A. Fix the bottom-edge join monopoly (chromeDrag.ts + chromeDrag.test.ts).**
Diagnosed: the bottom bank's cluster floats to the rail's far end (margin-left
auto), so the rail's UNION rect spans nearly the whole edge; `withinExpandedRect`
against that union makes every bottom-edge point a `join` — the dock hint never
shows and detached drops are impossible on that edge (operator-reported).
Fix: a rail qualifies for join when the MIN point-to-rect distance across its
`itemRects` is ≤ joinGapPx (point-to-rect = 0 inside, else Euclidean to nearest
edge/corner — the metric already used for rail tie-breaks). Tie-break across
qualifying rails by that same min distance. Keep `RailGeometry.rect` (the union)
— the merge treatment below draws it. Add tests: a bottom rail with items at
x 0–200 plus a far item at x 400–460, point mid-gap (x ~300, near edge) → `dock`;
point near the run or near the far item → `join` with correct insertion index
(the gap between run and far item maps to the index BETWEEN them).

**B. Merge means ride-along (chromeLayout.ts + chromeLayout.test.ts).**
A `join` now also sets the TARGET rail's `mode` to `"strip"` — merged tabs
become one connected ride-along set (open one, the neighbours slide along).
Dock keeps inheriting the source rail's mode. Update/extend the mover tests.
Note: the default bottom rail's nav spans the full edge, so once it converts to
strip its drawer spans the pane's width — accept that; it matches the strip
primitive's semantics.

**C. Merge treatment (ChromeSystem.css visuals, ChromeLabSlide.tsx wiring).**
While the verdict is `join`, make the merge legible: (1) keep the spacer slot;
(2) draw a join-variant drop hint — `chr-drop-hint` with `data-kind="join"` —
outlining the TARGET rail's tab-run box (accent-tinted, visually distinct from
the dock outline) so the rail you're merging into lights up; (3) give the ghost
`data-merging` with an accent treatment (border/tint) while over a join. The
drag state will need the target rail's run rect — extend ChromeDragState
(e.g. carry the measured rails or a railId→rect lookup) rather than re-measuring.
Visual tokens stay generic in ChromeSystem.css; policy stays in the slide.

Gate green (baseline 55 files / 413 tests, plus what you add) before reporting.
