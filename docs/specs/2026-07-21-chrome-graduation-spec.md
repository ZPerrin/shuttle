---
kind: spec
status: living
updated: 2026-07-21
---

# Chrome graduation — the bench system becomes Shuttle's chrome

The bench's ChromeSystem graduates as the app's real chrome implementation
(O10, M1). The app's existing `Shelf`/`RightRail`/`BottomRail` markup and the
bespoke `.shelf-*`/`.rail-*` rules in `global.css` are replaced by the system
primitives, driven by layout-as-data, wearing the operator-promoted prototype A
skin. All real functionality is retained; bench-only equipment stays benched.

## What moves, and where it lives

- `ChromeSystem.tsx` / `ChromeSystem.css`, `chromeLayout.ts`, `chromeDrag.ts`,
  `useChromeDrag.ts`, and the layout-projection helpers they need move from
  `decks/the-lab/slides/` to **`src/chrome/`** — one implementation, app-owned.
  The bench imports from `src/chrome/` thereafter (it already imports `src/`
  types), so A/B iteration keeps exercising the very code the app ships.
- The bench-only pieces stay in the deck: `Bench.tsx`, the lab slides, the
  settings-drawer machinery, bench tints, the DOCK tab and its drawer, the
  copy-to-clipboard serializer.

## The promoted skin (prototype A, 2026-07-21 taste pass)

`--chr-*` tokens are defined once at app scope in `global.css` `:root`:

| Token | Value | Note |
|---|---|---|
| `--chr-tab-depth` | 30px | replaces the split `--shelf-tab-h` / `--shelf-tab-w` pair |
| `--chr-corner` | 8px | |
| `--chr-tab-gap` | -1px | bank border-merge |
| `--chr-hover-lift` | 3px | the contiguous pull-out growth, not a translate |
| `--chr-peek` | 0px | |
| `--chr-open-ms` / `--chr-close-ms` | 240ms / 240ms | **close was instant before; drawers now set down** |
| `--chr-open-ease` | ease-out | overshoot 0 |
| `--chr-drawer` | 240px | strip drawer depth |
| `--chr-mnem-weight` | 2px | |
| drag thresholds | edgeSnap 48, joinGap 64, snapBack 200ms, ghost 0.85 | constants beside the layout data, not CSS |

Accent: `--shuttle-color-accent` in the **dark** theme block becomes `#1599b4`
(the tuning was chosen in dark). Light keeps `#2962ff` pending its own taste
pass. The other serialized colors were dark-theme inherits, not overrides.

## Layout-as-data

The app chrome becomes one `ChromeLayoutState` mirroring today's arrangement:

- `bottom-bank` (bank, offset null): `settings` (mark icon), `command`,
  `export` — export's registry entry exists only while `exportAvailable`; the
  renderer skips layout ids with no registry entry, so the layout data never
  needs to know.
- `bottom-arrange` (bank, offset ≈ where the arrange group sits today):
  `arrange` control tab (the four glyphs).
- `bottom-cluster` (bank, offset ≈ right-aligned home): `cluster` control tab
  (− / % / + / theme ☀☾).
- `right-rail` (bank, right edge, offset ≈ today's position): `readout`,
  `search`.

Drag/join/dock semantics come along whole (join flips a rail to strip,
ride-along drawers included). No app item declares `allowedEdges` — every
panel reflows (command index column form is already built) or scrolls under
the containment floor.

## Persistence

- Chrome layout persists to `localStorage` under `"shuttle.chromeLayout"`
  (same pattern as `shuttle.theme` / `shuttle.motion`). Operator decision
  2026-07-21: persist, not session-only.
- Resilience mirrors the address contract: unknown/stale item or rail ids in a
  stored layout degrade to the default arrangement, never a crash. A malformed
  payload is discarded.
- The "Movable chrome" preference persists as `"shuttle.movableChrome"`.

## Settings drawer (the real one)

Final rows, in order:

1. **Reduce motion** — existing, unchanged.
2. **Auto save** — new, checked by default, wired to nothing yet (the row is
   wanted on the surface now; the feature comes later).
3. **Movable chrome** — new, checked by default; unchecked removes every grip
   (the affordance disappears with the capability, exactly the bench's
   drag-enabled semantics).

**Dark mode row is removed** — theme stays reachable on the cluster's ☀/☾
button, and `shuttle.theme` persistence is untouched.

## Behavior kept as-is

- `useSurfaces` one-surface-at-a-time semantics, surface ids, and Escape
  dismissal; `keymap.ts` stays the single hotkey authority (the system's
  `ChromeHotkeyScope` is not mounted in the app — shelf `hotkey` props are
  simply not passed, and the primitives no-op without a scope).
- The presentation scene hides chrome exactly as today; drag exists only on
  the authoring surface.
- `window.__shuttle`, canvas addresses, routes, zoom, search: untouched.

## What does not come along

The DOCK tab and drawer, bench identity tints, the two-pane frame, per-pane
theming, the settings serializer, and the bench settings drawers. The bench
keeps them; the app never sees them.

## Verification bar

- `npm run gate` green; `App.test.tsx` updated where it asserts the old
  `.shelf-*` / `.rail-*` chrome (expect meaningful surgery — the classnames
  and DOM shape change).
- Stylesheet contract tests carry the system invariants jsdom can't compute
  live: containment floor (clamps + overflow), hover growth (not translate),
  token presence at `:root`.
- Live browser evidence per the taxonomy loop: default boot renders the same
  chrome arrangement as today wearing the new skin; drag → reload restores
  the dragged layout; disabling Movable chrome removes grips; stale
  `shuttle.chromeLayout` payload boots the default.
