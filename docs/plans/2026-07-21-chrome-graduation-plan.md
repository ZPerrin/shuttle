---
kind: plan
status: living
updated: 2026-07-21
---

# Chrome Graduation Implementation Plan

> **For agentic workers:** execute task-by-task against
> [the spec](../specs/2026-07-21-chrome-graduation-spec.md); run `npm run gate`
> at every task boundary and finish with the live browser matrix (Task 8).
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The bench ChromeSystem becomes Shuttle's real chrome — same
functionality, layout-as-data, drag, prototype A skin.

**Architecture:** Move the system modules to `src/chrome/` (bench re-imports
them); express today's app chrome as one `ChromeLayoutState` + item registry
rendered by the system primitives; persist layout and the movable-chrome
preference in localStorage with stale-state degradation; retire the bespoke
`.shelf-*`/`.rail-*` CSS in favor of the `--chr-*` token contract at `:root`.

**Tech stack:** React 19, Vite, vitest + jsdom (stylesheet contract tests),
the repo gate. No new dependencies.

---

### Task 1: Move the system to `src/chrome/`

**Files:**
- Move (git mv, imports updated): `decks/the-lab/slides/ChromeSystem.tsx`,
  `ChromeSystem.css`, `chromeLayout.ts`, `chromeLayout.test.ts`,
  `chromeDrag.ts`, `chromeDrag.test.ts`, `useChromeDrag.ts`,
  `useChromeDrag.test.ts`, `interaction.ts`, `interaction.test.ts`
  → `src/chrome/<same name>`
- Modify: `decks/the-lab/slides/ChromeLabSlide.tsx`, `Bench.tsx`,
  `VisualAttentionSlide.tsx` (imports `../../../src/chrome/...`)

- [ ] `git mv` the ten files; fix the moved files' relative imports (they
      import each other by `./name` — unchanged; `interaction` likewise).
- [ ] Repoint the three bench consumers' imports.
- [ ] `initialChromeLayout()` in `chromeLayout.ts` is the BENCH's default
      arrangement — move it (and its doc comment) into `ChromeLabSlide.tsx`;
      `src/chrome/chromeLayout.ts` keeps only the types + `moveItem`.
      Update `chromeLayout.test.ts` to build its fixture states inline.
- [ ] Graduate the shared drag feedback out of `ChromeLabSlide.tsx` into a new
      `src/chrome/ChromeDragFeedback.tsx`: `ChromeGhost` (prop type narrows to
      `{ label: string; icon?: ReactNode; iconScale?: number }` instead of the
      bench's `ChromeItemDef`), `dockHintStyle`, `joinHintStyle` — exported;
      bench imports them.
- [ ] Run: `npm run gate` — expect 57 files / 448 tests green, all paths resolved.
- [ ] Commit: `refactor(chrome): system modules graduate to src/chrome — bench re-imports`

### Task 2: App token contract + promoted skin in `global.css`

**Files:**
- Modify: `src/styles/global.css` (`:root` block, dark block)
- Modify: `src/styles/tokens.ts` / `tokens.test.ts` if they enumerate root tokens

- [ ] Add to `:root` (values are the promoted prototype A set):

```css
/* Chrome system token contract (see src/chrome/ChromeSystem.css). */
--chr-tab-depth: 30px;
--chr-corner: 8px;
--chr-tab-gap: -1px;
--chr-hover-lift: 3px;
--chr-peek: 0px;
--chr-open-ms: 240ms;
--chr-close-ms: 240ms;
--chr-open-ease: ease-out;
--chr-drawer: 240px;
--chr-mnem-weight: 2px;
--chr-icon-base: 18px;
--chr-grip-size: 22px;
--chr-ghost-opacity: 0.85;
```

- [ ] In the dark-theme block, set `--shuttle-color-accent: #1599b4;`
      (light keeps `#2962ff`).
- [ ] Stylesheet contract test: `:root` declares every `--chr-*` token above;
      dark accent equals `#1599b4`.
- [ ] Run: `npm run gate`.
- [ ] Commit: `feat(chrome): app token contract + promoted dark accent`

### Task 3: App layout data + persistence

**Files:**
- Create: `src/chrome/appChromeLayout.ts`, `src/chrome/appChromeLayout.test.ts`
- Create: `src/chrome/chromeLayoutStore.ts`, `src/chrome/chromeLayoutStore.test.ts`

- [ ] `appChromeLayout.ts` — the app's default arrangement and drag constants:

```ts
import type { ChromeLayoutState } from "./chromeLayout";

/** Item ids the app chrome knows; the registry (AppChrome) renders them. */
export const APP_CHROME_ITEM_IDS = [
  "settings", "command", "export", "arrange", "cluster", "readout", "search",
] as const;

export const APP_DRAG_THRESHOLDS = { edgeSnapPx: 48, joinGapPx: 64 } as const;
export const APP_SNAP_BACK_MS = 200;

/** Mirrors the pre-graduation chrome: settings/command/export bank at the
 *  bottom-left, arrange + cluster on their own bottom rails, readout/search
 *  on the right edge at the rail default (30%). */
export function defaultAppChromeLayout(): ChromeLayoutState {
  return {
    rails: [
      { id: "bottom-bank", edge: "bottom", mode: "bank", offset: null,
        itemIds: ["settings", "command", "export"] },
      { id: "bottom-arrange", edge: "bottom", mode: "bank", offset: 0.52,
        itemIds: ["arrange"] },
      { id: "bottom-cluster", edge: "bottom", mode: "bank", offset: 0.78,
        itemIds: ["cluster"] },
      { id: "right-rail", edge: "right", mode: "bank", offset: null,
        itemIds: ["readout", "search"] },
    ],
  };
}
```

  (Tune the two offsets against the live rail during Task 8 — they are data,
  not styling.)
- [ ] `chromeLayoutStore.ts` — load/save with degradation:

```ts
import type { ChromeLayoutState, ChromeRailSpec } from "./chromeLayout";

const STORAGE_KEY = "shuttle.chromeLayout";
const EDGES = new Set(["top", "bottom", "left", "right"]);
const MODES = new Set(["bank", "strip"]);

/** A stored layout loads only if every rail parses and every item id is one
 *  the app knows; anything else degrades to null (caller boots the default). */
export function loadChromeLayout(knownIds: readonly string[]): ChromeLayoutState | null;
export function saveChromeLayout(layout: ChromeLayoutState): void;
export function clearChromeLayout(): void;
```

  Validation: payload is `{ rails: [...] }`; each rail has string `id`,
  `edge` ∈ EDGES, `mode` ∈ MODES, `offset` null or 0..1 number, `itemIds`
  a non-empty string array ⊆ knownIds; no item id appears twice across rails.
  Wrap `localStorage` access in try/catch (private mode) returning null.
- [ ] Tests: roundtrip; malformed JSON → null; unknown item id → null;
      duplicate item across rails → null; empty rails accepted (all docked
      items removed is unrepresentable — moveItem never empties all).
- [ ] Run: `npm run gate`.
- [ ] Commit: `feat(chrome): app default layout + persisted layout store`

### Task 4: Movable-chrome preference

**Files:**
- Create: `src/chrome/movableChrome.ts`, `src/chrome/movableChrome.test.ts`

- [ ] Mirror `src/app/theme.ts`'s storage pattern: key
      `"shuttle.movableChrome"`, values `"on"`/`"off"`, default **on**;
      export `useMovableChrome(): { movable: boolean; toggle: () => void }`.
- [ ] Tests: default on; toggle persists; garbage stored value → default.
- [ ] Run: `npm run gate`.
- [ ] Commit: `feat(chrome): movable-chrome preference (default on, persisted)`

### Task 5: `AppChrome` — the real chrome, rendered from data

**Files:**
- Create: `src/app/AppChrome.tsx`
- Modify: `src/App.tsx` (swap `<BottomRail/>`/`<RightRail/>` for `<AppChrome/>`)
- Delete: `src/app/Shelf.tsx`, `src/app/RightRail.tsx`, `src/app/BottomRail.tsx`
- Modify: `src/App.test.tsx` (chrome DOM assertions)

- [ ] `AppChrome.tsx` responsibilities (one component, ~250 lines):
  - Props: everything `BottomRail`+`RightRail` take today (activeSurface,
    onToggleSurface, zoomPercent, onCommand, theme, arrangement,
    exportAvailable, and the five panels) — App.tsx's wiring is unchanged.
  - State: `layout` from `loadChromeLayout(APP_CHROME_ITEM_IDS) ??
    defaultAppChromeLayout()`; every `setLayout` also `saveChromeLayout`.
  - Registry: `Record<string, ChromeItemDef-shaped>` with entries — `settings`
    (shelf, ShuttleMark icon), `command` (shelf, "COMMAND", mnemonic 0),
    `export` (shelf, present only when `exportAvailable`), `readout` /
    `search` (shelves, mnemonic 0), `arrange` (control tab hosting today's
    four glyph buttons), `cluster` (control tab hosting − / % / + / ☀☾).
    The renderer skips layout ids absent from the registry (export off).
  - Render: port the bench's `renderRail` (bank → `ChromeBankRail` of
    `ChromeShelf`/`ChromeControlTab`; strip → `ChromeStripRail`), the drag
    spacer splice, `ChromeGhost` + dock/join hints from `ChromeDragFeedback`.
  - Shelf open state: `isOpen = activeSurface === id`, `onToggle =
    () => onToggleSurface(id)`; strip rails map `openId` the same way.
    `closeMs` = the `--chr-close-ms` value (pass 240; single source is fine —
    read via `getComputedStyle` is not warranted).
  - Drag: `useChromeDrag` with `paneRef` = the chrome root (a full-viewport
    `div.app-chrome` that is `position: fixed; inset: 0; pointer-events:
    none` — rails inside re-enable). Grips wired only when `movable`.
  - No `ChromeHotkeyScope`; no shelf `hotkey` props — `keymap.ts` remains the
    only hotkey authority.
- [ ] Swap into `App.tsx`; delete the three retired components.
- [ ] `App.test.tsx`: update chrome queries (tabs are `.chr-tab` buttons with
      the same accessible names/labels as before — assert by role+name, not
      classname, wherever possible while touching them anyway).
- [ ] Run: `npm run gate`.
- [ ] Commit: `feat(chrome): AppChrome renders the real chrome from layout data with drag`

### Task 6: Settings drawer surgery

**Files:**
- Modify: `src/app/SettingsDrawer.tsx`
- Modify: `src/App.tsx` (pass movable state), `src/App.test.tsx`

- [ ] Final rows: **Reduce motion** (unchanged) · **Auto save** (checkbox,
      defaultChecked, wired to local state only, `aria-label="Auto save"`) ·
      **Movable chrome** (checkbox bound to `useMovableChrome`). Dark-mode row
      deleted (theme stays on the cluster ☀︎/☾ button).
- [ ] Tests: settings drawer shows exactly the three rows; toggling Movable
      chrome removes every `.chr-grip` from the document.
- [ ] Run: `npm run gate`.
- [ ] Commit: `feat(chrome): settings — dark mode out, auto save + movable chrome in`

### Task 7: Retire the bespoke chrome CSS

**Files:**
- Modify: `src/styles/global.css`
- Modify: `src/styles/globalCss.test.ts`

- [ ] Census first (per AGENTS): `grep -rn "shelf-\|rail-" src decks` — every
      surviving consumer must be App-side content styling, not chrome box
      styling. Delete the `.shelf-*` / `.rail-*` chrome rules; keep/rename
      content-only rules the arrange glyphs, cluster buttons, and drawer
      bodies still need (new `app-chrome-*` classnames, styled in
      `global.css` beside the other app content).
- [ ] `globalCss.test.ts`: replace retired `.shelf-*` assertions with the
      system invariants the spec names — containment floor (`.chr-drawer` /
      `.chr-shelf-panel` overflow + clamps), hover growth (hover rules set
      `height`/`width`, not translate), token presence.
- [ ] Run: `npm run gate`.
- [ ] Commit: `refactor(chrome): bespoke shelf/rail CSS retired for the system contract`

### Task 8: Live browser matrix (taxonomy evidence loop)

Dev server on the worktree; presentation scene is NOT the surface here — this
is authoring-surface chrome, so drive the default canvas boot.

- [ ] Default boot renders the graduated chrome in today's arrangement wearing
      the promoted skin (screenshot).
- [ ] Every surface opens/closes with the 240ms set-down: command, readout,
      search, settings, export (visible when available).
- [ ] Hover a bottom and a right tab: pull-out growth, seated edge flush.
- [ ] Drag COMMAND to the right rail; join; reload — arrangement restored
      (persistence). `localStorage.setItem("shuttle.chromeLayout", "garbage")`
      then reload — default arrangement, no crash.
- [ ] Settings → Movable chrome off: grips gone, drag dead; on: restored.
- [ ] Presentation scene (`?view=presentation&slide=...`): chrome hidden as
      before; Escape path unchanged.
- [ ] Keymap: C/R/S/E, arrange 1–4, zoom ± 0, theme toggle — all live.
- [ ] Commit any Task-8 fixes individually; finish with `npm run gate`.

### Task 9: Docs touch-up

- [ ] `decks/the-lab/README.md`: the chrome system now lives in `src/chrome/`;
      the bench consumes it (one sentence, in the ChromeLabSlide bullet).
- [ ] `AGENTS.md` gains nothing; roadmap/Last-Turn updates belong to weave.
- [ ] Commit: `docs(the-lab): point at the graduated src/chrome home`

## Self-review

- Spec coverage: moves (T1), skin/tokens (T2), layout+persistence (T3),
  movable pref (T4), re-implementation + registry + drag + hotkey posture
  (T5), settings surgery (T6), CSS retirement + contract tests (T7), live
  evidence bar (T8), docs (T9). Dock exclusion is structural (never enters the
  registry). ✓
- Types referenced across tasks: `ChromeLayoutState`/`ChromeRailSpec`
  (chromeLayout), `APP_CHROME_ITEM_IDS`/thresholds (T3) consumed in T5,
  `useMovableChrome` (T4) consumed in T5/T6. ✓
- No placeholders: instruction-complete for moves; code shapes given where
  code is new; App.test surgery is inherently discovery-driven and scoped. ✓
