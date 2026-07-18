---
kind: plan
status: living
updated: 2026-07-18
---

# Rail & Shelf Chrome Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the floating `AppChrome` with the edge-docked Rail & Shelf system specified in [docs/specs/rail-shelf-chrome.md](../specs/rail-shelf-chrome.md).

**Architecture:** One `useSurfaces` hook owns which chrome surface is open (toggle semantics, one at a time). Two rails (bottom, right) hold manila-style tabs whose drawers roll from their edge; search/export stay floating summons. Canvas keyboard model gains a deck-focus mode with spatial arrow navigation. Theming becomes a two-token-set CSS-var flip.

**Tech Stack:** React 19 + TypeScript + Vite, plain CSS in `src/styles/global.css`, tokens in `src/styles/tokens.ts`, vitest.

**Process (operator-directed experiment):** No TDD. Each task: implement → `npm run gate` (tsc + vitest) → commit. When a task invalidates an existing test file, updating/deleting that test is part of the task (maintenance, not TDD). New tests, code review, and spec review all happen at end of slice.

**Sequencing:** Tasks run in order; most touch `src/scenes/CanvasScene.tsx`, so do not parallelize tasks that share it.

---

### Task 1: Prune route commands

Route membership becomes drag-only.

**Files:**
- Modify: `src/app/commands.ts` (remove 4 ids + catalog entries)
- Modify: `src/app/keymap.ts` (remove `r`, `[`, `]` bindings)
- Modify: `src/scenes/CanvasScene.tsx` (remove dispatch cases ~1329–1359; remove now-unused `appendCurrentFrameToRoute`, `moveRouteStop`, `removeRouteStop` and the `isOrphanFrameFocused` guard if nothing else uses them — verify with grep before deleting; drag-and-drop uses the `slideRoute.ts` primitives directly and must keep working)
- Tests: update `src/app/commands.test.ts`, `src/app/keymap.test.ts`, `src/app/CommandPalette.test.tsx`, and any CanvasScene/App tests referencing `route.append.current`, `route.move.earlier`, `route.move.later`, `route.remove.current`

- [ ] Remove ids `route.append.current | route.move.earlier | route.move.later | route.remove.current` from the `CommandId` union and `commandCatalog`
- [ ] Remove the three key bindings; `r`/`R` returns nothing for now (Task 3 reassigns it)
- [ ] Remove dispatch cases and orphaned handlers in CanvasScene; run `grep -rn "moveRouteStop\|appendCurrentFrameToRoute\|removeRouteStop" src` to confirm no remaining references
- [ ] Update affected tests
- [ ] Run `npm run gate` — expect PASS
- [ ] Commit: `feat(chrome): route membership goes drag-only — the four route commands retire`

### Task 2: SurfaceManager

**Files:**
- Create: `src/app/useSurfaces.ts`
- Modify: `src/app/commands.ts`, `src/app/keymap.ts` (id renames only), `src/scenes/CanvasScene.tsx`
- Tests: update `src/app/commands.test.ts`, `src/app/keymap.test.ts`, and palette-related tests for renamed ids

- [ ] Create the hook:

```ts
import { useCallback, useState } from "react";

export type SurfaceId = "command" | "readout" | "search" | "export" | "settings";

/** One chrome surface open at a time; a surface's own summon toggles it away. */
export function useSurfaces() {
  const [active, setActive] = useState<SurfaceId | null>(null);
  const toggle = useCallback(
    (id: SurfaceId) => setActive((current) => (current === id ? null : id)),
    [],
  );
  const dismiss = useCallback(() => setActive(null), []);
  return { active, toggle, dismiss };
}
```

- [ ] Rename command ids (find/replace across src incl. tests): `palette.command` → `surface.command`, `palette.search` → `surface.search`, `deck.export` → `surface.export`, `palette.dismiss` → `surface.dismiss`
- [ ] In CanvasScene: delete `activePalette`, `isExportOpen`, `PaletteKind`, and the force-close effect (~line 311); replace with `const surfaces = useSurfaces()`. Derivations: `isCommandOpen = surfaces.active === "command"`, etc. `surface.command|search|export` dispatch cases become `surfaces.toggle(...)` (export still guarded by `exportAvailable`; search still records `previousOverviewScaleRef` and clears `presentedSlideId` on open)
- [ ] `surface.dismiss` peel order becomes: `surfaces.active` → `presentedSlideId` → (Task 6 adds expanded-deck collapse)
- [ ] Text-input guard stays where it is: `keymap.ts` already returns null from text-entry targets, which is exactly the spec's "toggle unless focus is in a form input"
- [ ] Run `npm run gate`; commit: `feat(chrome): one SurfaceManager owns the open surface`

### Task 3: Keymap remap + command groups

**Files:**
- Modify: `src/app/commands.ts`, `src/app/keymap.ts`, `src/scenes/CanvasScene.tsx`
- Tests: update `src/app/keymap.test.ts`, `src/app/commands.test.ts`

- [ ] New/changed commands in `commands.ts` — add `group` to `CommandDefinition`:

```ts
export type CommandGroup = "canvas" | "compose" | "surfaces" | "chrome";
// added to CommandDefinition: group: CommandGroup;
```

Final catalog (id · label · shortcut · group): `zoom.in` · Zoom in · `=` · canvas; `zoom.out` · Zoom out · `-` · canvas; `canvas.reset` · Reset canvas · `0` · canvas; `canvas.overview` · Fit canvas scene · — · canvas; `deck.expand.toggle` · Expand/collapse deck · `E / ↵` · canvas; `nav.left|nav.right|nav.up|nav.down` · Navigate · arrows · canvas (render as one index row "Arrows · navigate decks & slides"); `slide.create` · Create slide · `N` · compose; `slide.frame.current` · Toggle presentation scene · `F` · compose; `surface.command` · Command index · `C` · surfaces; `surface.readout` · Readout · `R` · surfaces; `surface.search` · Search slides · `S` · surfaces; `surface.export` · Export deck… · `X` · surfaces; `surface.dismiss` · Dismiss · `Esc` · surfaces; `chrome.toggle` · Toggle chrome · `\` · chrome; `chrome.theme.toggle` · Toggle dark mode · — · chrome. Remove `deck.stack.toggle` (subsumed by `deck.expand.toggle`).
- [ ] Keymap: `c→surface.command`, `r→surface.readout`, `s→surface.search`, `x→surface.export`, `e`+`Enter`→`deck.expand.toggle`, arrows→`nav.left/right/up/down`; delete the `o` binding; keep `=,-,0,\,n,f`, Escape→`surface.dismiss`, Ctrl/Cmd+K→`surface.command`
- [ ] CanvasScene dispatch, interim wiring (Task 6 finishes it): `nav.right/left` → existing `focusAdjacentRouteFrame(±1)`; `nav.up/down` → no-op; `deck.expand.toggle` → old `toggleDeckStack` behavior in single-deck scenes, and in the canvas scene `setCanvasDeckExpansion` on the active deck (expand if collapsed, collapse if expanded); `surface.readout` → `surfaces.toggle("readout")`; `chrome.theme.toggle` → no-op until Task 9
- [ ] Run `npm run gate`; commit: `feat(chrome): the keymap goes left-hand — C R S X E, arrows navigate`

### Task 4: Zoom snaps

**Files:**
- Modify: `src/scenes/CanvasScene.tsx` (`zoom.in`/`zoom.out` cases)

- [ ] Replace both `actions.flyToScale(...)` calls with immediate sets, preserving the existing zoom-out "return to previous overview scale" logic:

```ts
setViewportImmediately(
  zoomAtPoint(viewport, { point: viewportCenter(), nextScale }),
);
```

(`zoomAtPoint` is exported from `src/canvas/viewport.ts`; import it. Keep `previousOverviewScaleRef` bookkeeping identical. Wheel/pinch zoom is untouched.)
- [ ] Run `npm run gate`; commit: `feat(canvas): keyboard zoom snaps — no flight`

### Task 5: Shelf primitive + rails shell

**Files:**
- Create: `src/app/Shelf.tsx` (`ShelfTab`, `Drawer` primitives), `src/app/BottomRail.tsx`, `src/app/RightRail.tsx`, `src/app/ShuttleMark.tsx` (move the SVG out of AppChrome verbatim)
- Modify: `src/scenes/CanvasScene.tsx` (render rails), `src/styles/global.css`

- [ ] `Shelf.tsx` contracts:

```tsx
type ShelfTabProps = {
  label: string;            // "COMMAND"
  mnemonicIndex: number;    // which letter gets the underline (0 for C̲OMMAND, 0 for R̲EADOUT)
  edge: "bottom" | "right";
  isOpen: boolean;
  onToggle: () => void;
  controlsId: string;       // aria-controls target
};
type DrawerProps = {
  id: string;
  edge: "bottom" | "right";
  isOpen: boolean;
  children: ReactNode;      // unmounts children when closed
};
```

Tab: `<button class="shelf-tab" data-edge={edge} aria-expanded>` with the mnemonic letter wrapped in `<span class="shelf-mnemonic">`. Drawer: `<section class="shelf-drawer" data-edge={edge} role="dialog" aria-modal="false">`, mounted only when open, with a roll-out animation (translate from its edge, ~180ms ease-out, and respect `prefers-reduced-motion`).
- [ ] `BottomRail` renders: mark handle button (ShuttleMark; wired to `surfaces.toggle("settings")` — drawer content lands in Task 10), the C̲OMMAND tab, and a right-aligned `<div class="rail-cluster">` placeholder (filled in Task 8). `RightRail` renders the R̲EADOUT tab, vertical writing mode.
- [ ] CanvasScene renders both rails where `<AppChrome>` renders today (~line 1606), visible when `isChromeVisible && !presentedSlideId`. AppChrome itself stays mounted this task (dies in Task 7)
- [ ] CSS (`global.css`): `.rail` fixed strips flush to their edge, transparent background, no border; `.shelf-tab` is the manila tab — top-rounded trapezoid feel via `border-radius: 8px 8px 0 0` (right edge: `8px 0 0 8px`), `background: var(--shuttle-color-panel)`, hairline `1px solid var(--shuttle-color-grid)` with the edge-facing side borderless so it reads as peeking from the edge, uppercase, `letter-spacing: 0.14em`, `font-size: 0.72rem`, `color: var(--shuttle-color-muted)`; `.shelf-mnemonic { text-decoration: underline; text-decoration-color: var(--shuttle-color-accent); text-underline-offset: 3px; }`; `.shelf-drawer` panels share palette styling (panel bg, hairline border, `var(--shuttle-elevation-panel)`)
- [ ] Run `npm run gate`; commit: `feat(chrome): rails and shelves — tabs peek from the edges`

### Task 6: Canvas keyboard model — spatial deck focus

**Files:**
- Create: `src/canvas/deckNeighbors.ts`
- Modify: `src/scenes/CanvasScene.tsx`, `src/canvas/Canvas.tsx`, `src/styles/global.css`

- [ ] Pure geometry module:

```ts
import type { SlideDefinition } from "../decks/deckContract";
export type Direction = "left" | "right" | "up" | "down";

/** Centroid of each deck's slides, keyed by deckId. */
export function deckCentroids(slides: SlideDefinition[]): Map<string, { x: number; y: number }>;

/**
 * Nearest deck in the half-plane for the direction: candidates must lie
 * strictly beyond the origin deck on the primary axis; score = primary-axis
 * distance + 2 × off-axis distance; lowest score wins; null when empty.
 */
export function neighborDeck(
  centroids: Map<string, { x: number; y: number }>,
  fromDeckId: string,
  direction: Direction,
): string | null;
```

(Adjust the `SlideDefinition` import path to wherever the type actually lives — check `src/canvas/deckLayout.ts` imports.)
- [ ] CanvasScene state: add `focusedDeckId: string | null`, initialized to `activeSourceDeckId`; kept in sync when expansion or click changes the active deck
- [ ] Dispatch semantics (canvas scene):
  - deck-focus mode (`expandedDeckId === null`): `nav.*` moves `focusedDeckId` via `neighborDeck(deckCentroids(slides), focusedDeckId, dir)` (no viewport flight — the cue moves, the camera stays); `deck.expand.toggle` → `setCanvasDeckExpansion(focusedDeckId, focusedDeckId)`
  - slide mode (`expandedDeckId` set): `nav.left/right` → `focusAdjacentRouteFrame(∓1/±1)` (already wraps); `nav.up/down` → `neighborDeck(..., expandedDeckId, dir)` and if found `setCanvasDeckExpansion(neighbor, neighbor)` (that function already collapses the old deck and expands the new); `deck.expand.toggle` → `setCanvasDeckExpansion(expandedDeckId, null)` (collapse)
  - presentation (`presentedSlideId`): `nav.left/right` behave as today; `nav.up/down` no-op
  - single-deck scenes: `nav.left/right` as today; `deck.expand.toggle` keeps old `toggleDeckStack` behavior
- [ ] `surface.dismiss` peel gains a layer: surface → presentation → expanded-deck collapse
- [ ] Focus cue: pass `focusedDeckId` into `Canvas`; slides of that deck get `data-deck-focused="true"`; CSS: a soft accent halo — `box-shadow: 0 0 0 2px color-mix(in srgb, var(--shuttle-color-accent) 45%, transparent)` on the card (match however slide cards are classed in `global.css`)
- [ ] Expand/close emphasis: when `setCanvasDeckExpansion` expands a deck, set a transient `data-deck-expanding` on its cards for one animation: scale 0.985→1, 240ms ease-out, removed on animationend; same class on collapse
- [ ] Run `npm run gate`; commit: `feat(canvas): arrows walk the canvas — spatial deck focus, expand on E`

### Task 7: Readout drawer; AppChrome retires

**Files:**
- Create: `src/app/ReadoutDrawer.tsx`
- Delete: `src/app/AppChrome.tsx`, `src/app/AppChrome.test.tsx`
- Modify: `src/scenes/CanvasScene.tsx`, `src/styles/global.css`
- Tests: `src/App.test.tsx` and any test querying `canvas-state-readout` moves to the drawer (open it first via `R` or render assertion on the rail)

- [ ] `ReadoutDrawer` = the Drawer primitive on the right edge carrying AppChrome's data, thin and vertical: presentation id, active deck (title + id + hover-context flag), then the stat list (Slide, Frame, Route n/m, Slides n/m, Layout, X, Y, Scale, Persist) as a single narrow column of `dt/dd` pairs. Keep `data-testid="canvas-state-readout"` on the drawer body. Props: same fields `AppChrome` takes today minus the command-button props
- [ ] Delete AppChrome; CanvasScene renders `ReadoutDrawer` behind `surfaces.active === "readout"`; the Commands button is gone (tab replaced it)
- [ ] Run `npm run gate`; commit: `feat(chrome): the readout docks right — the floating chrome retires`

### Task 8: Command index drawer

**Files:**
- Create: `src/app/CommandIndex.tsx`
- Delete: `src/app/CommandPalette.tsx`, `src/app/CommandPalette.test.tsx`
- Modify: `src/scenes/CanvasScene.tsx`

- [ ] `CommandIndex` = Drawer on the bottom edge. No filter input. Groups rendered in order canvas → compose → surfaces → chrome, each a titled column (`<h3>` small-caps) of rows: label left, `<kbd>` right. Collapse the four `nav.*` entries into one row "Navigate decks & slides · ←→↑↓". Hide `surface.export` when `exportAvailable` is false (reuse the existing `paletteCommands` filter). Clicking a row dispatches via the existing `handlePaletteCommand` path (which now closes the command surface after dispatch)
- [ ] CanvasScene: swap `CommandPalette` for `CommandIndex` behind `surfaces.active === "command"`
- [ ] Run `npm run gate`; commit: `feat(chrome): the command palette becomes an index — press C, read, press C`

### Task 9: Theming — dark token set

**Files:**
- Modify: `src/styles/tokens.ts`, `src/styles/global.css`, `src/styles/tokens.test.ts`, `src/styles/globalCss.test.ts`
- Create: `src/app/theme.ts`
- Modify: `src/App.tsx` (apply persisted theme at boot)

- [ ] `tokens.ts`: export `darkTokens: ShuttleTokens` with the same shape:

```ts
export const darkTokens: ShuttleTokens = {
  ...tokens,
  color: {
    canvas: "#14161d",
    ink: "#e8eaf2",
    muted: "#9aa1b5",
    panel: "#1d2029",
    panelAlt: "#232a3d",
    accent: "#5b8cff",
    accentWarm: "#ff8f61",
    grid: "rgba(232, 234, 242, 0.08)",
    shadow: "rgba(0, 0, 0, 0.5)",
  },
  elevation: {
    panel: "0 20px 60px rgba(0, 0, 0, 0.45)",
    floating: "0 24px 80px rgba(0, 0, 0, 0.6)",
  },
};
```

- [ ] `global.css`: add `:root[data-theme="dark"] { ... }` mirroring the dark color/elevation vars (keep `--shuttle-motion-smooth` where it is). Extend the existing tokens↔css sync tests to assert both blocks against both token sets — same mechanism, second fixture
- [ ] `theme.ts`:

```ts
export type ThemePreference = "light" | "dark";
const KEY = "shuttle.theme";
export function loadTheme(): ThemePreference; // localStorage, else prefers-color-scheme, else "light"
export function applyTheme(theme: ThemePreference): void; // sets <html data-theme>, persists to localStorage
export function toggleTheme(): ThemePreference;
```

- [ ] `App.tsx` applies `loadTheme()` once at mount; CanvasScene wires `chrome.theme.toggle` → `toggleTheme()`
- [ ] Sweep `global.css` for any hardcoded colors on chrome/palette/canvas surfaces that should reference vars (fix only where dark mode visibly breaks)
- [ ] Run `npm run gate`; commit: `feat(theme): a dark token set — data-theme flips the chrome`

### Task 10: Utility cluster + settings drawer

**Files:**
- Create: `src/app/SettingsDrawer.tsx`
- Modify: `src/app/BottomRail.tsx`, `src/scenes/CanvasScene.tsx`, `src/styles/global.css`, `src/canvas/useViewportController.ts` (motion preference)

- [ ] Fill `.rail-cluster` in BottomRail: zoom-out button (dispatches `zoom.out`), live zoom readout `Math.round(viewport.scale * 100) + "%"` (click → `canvas.reset`), zoom-in button, theme toggle (dispatches `chrome.theme.toggle`, icon flips with current theme). Quiet styling: muted ink, no borders until hover, hairline divider from the tabs
- [ ] `SettingsDrawer` = Drawer on the bottom edge anchored at the mark handle: theme toggle (same dispatch), and a "Reduce motion" checkbox persisted at localStorage `shuttle.motion` (`"full" | "reduced"`)
- [ ] `useViewportController`: the existing `prefersReducedMotion()` check ORs with the stored preference (read via a small exported helper in `theme.ts` or a new `src/app/motion.ts` — keep it one function, `motionReduced(): boolean`)
- [ ] Run `npm run gate`; commit: `feat(chrome): the mark opens settings; zoom and theme ride the rail`

### Task 11: Active-slide beacon + summon restyle

**Files:**
- Modify: `src/canvas/Canvas.tsx`, `src/styles/global.css` (beacon); `src/styles/global.css` for `.search-palette`, `.export-palette`, `.notice-layer` (restyle only — no markup changes unless a class is missing)

- [ ] Beacon: the card whose slide id equals `activeSlideId` gets `data-subject="true"` in canvas scene; CSS: a thin accent keyline + a small filled corner tick (`::after`, 8px triangle, accent), calm enough to live on screen permanently; excluded in presentation scene (that scene renders its own surface)
- [ ] Restyle pass to match the shelf language: palettes and notices adopt the same panel background, hairline border, tightened radius (`--shuttle-radius-panel` drops 20px → 14px in BOTH token sets — update sync fixtures), softer elevation, small-caps letterspaced headings; notice layer stacks bottom-center above the rail with a gap for it
- [ ] Verify both themes by eye in the agent browser tab (port 5193) before committing
- [ ] Run `npm run gate`; commit: `style(chrome): the beacon lands; summons and notices join the shelf language`

---

### End of slice (separate session-level work, not subagent tasks)

1. **Tests after the fact:** behavioral tests for `useSurfaces` (toggle/one-at-a-time), `deckNeighbors` (half-plane + scoring + null), keymap remap table, theme load/apply/toggle, CommandIndex grouping/export-gating, dismiss peel order.
2. **Double review:** /code-review over the branch diff, then spec review against `docs/specs/rail-shelf-chrome.md`.
3. **Evidence loop:** two-tab browser pass (operator 5194, agent 5193) — keyboard-only traversal, both themes, zoom snap, toggle semantics from every surface.
