---
kind: spec
status: living
updated: 2026-07-18
---

# Rail & Shelf chrome

The floating control chrome becomes an edge-docked system: minimal **rails** hugging the screen edges, holding manila-folder-style **tabs** that roll out **drawers**. Progressive disclosure, mnemonic hotkey hints, full keyboard operability. Approved 2026-07-18 (O5, M3).

## Vocabulary

- **Rail** — a thin persistent strip flush against a screen edge. Hidden in the presentation scene.
- **Tab** — a label peeking from a rail like the tab of a manila folder (no "folder" visible). Its hotkey letter is underlined (mnemonic).
- **Drawer** — the panel a tab rolls out from its edge. Short, deliberate roll-out/roll-away animation.
- **Hidden summon** — a surface with a hotkey but no rail presence (floating palette, as today).

## Surfaces

| Surface | Kind | Key | Placement |
|---|---|---|---|
| Command index | drawer | `C` | bottom rail, tab beside the mark |
| Readout | drawer | `R` | right rail, thin vertical tab |
| Search | hidden summon | `S` | centered floating palette |
| Export | hidden summon | `X` | centered floating palette (dev-only, as now) |
| Settings | drawer | (click) | bottom rail; the shuttle mark **is** its tab/handle |
| Utility cluster | inline rail element | — | bottom rail, right-aligned: zoom−, live zoom %, zoom+, theme toggle. Non-expanding. Subtler than Excalidraw's. |
| Notice layer | ephemeral | — | unchanged behavior, restyled, stacked above the bottom rail |

The floating `AppChrome` is deleted. Its readouts move to the Readout drawer; its Commands button is superseded by the tab. The shuttle mark is the persistent brand element and doubles as the Settings handle.

**Rail membership rule:** a surface earns a tab only if it has a top-level hotkey *and* its content expands from an edge. Everything else is a hidden summon. Sole exception: the mark-handle, which is click-only — it is brand first, tab second.

## Command drawer

No filter input. A static grouped index of every command — groups drawn from the command catalog (roughly: canvas, composition, surfaces, chrome settings) — each entry showing label + key; expand renders as `E / ↵`. Chrome settings (theme, motion) appear as a group inside it. Press `C` again: it pops away.

## Readout drawer

Live global state, thinly and vertically represented: active deck, slide, frame, route position, slide counts, layout mode, viewport x/y/scale, persist status.

## Keyboard model

One **SurfaceManager** owns the open surface (`command | readout | search | export | settings | null`, one at a time) and implements **toggle semantics globally**: a surface's summon key closes it when open — unless focus is in a form input. `Esc` dismisses layer by layer.

Canvas has two arrow-key modes:

- **Deck-focus mode** (nothing expanded): arrows move deck focus **spatially** — the geometrically sensible neighbor wins per direction. The focused deck shows a subtle visual cue. `E` or `Enter` expands the focused deck (a touch more animation on expand and close).
- **Slide mode** (a deck expanded): left/right run the deck carousel and **wrap** at the ends. Up/down collapses the current deck, hops to the deck spatially above/below, and expands it. `Esc` collapses back to deck-focus mode.

All top-level keys are left-hand (mouse lives in the right hand). Zoom in/out **snaps** — the current transition is removed.

## Pruned

Route membership becomes drag-only. Remove entirely (commands, keymap entries, dispatch cases, orphaned handlers):

- `route.append.current` (`R` — key freed for Readout)
- `route.move.earlier` (`[`)
- `route.move.later` (`]`)
- `route.remove.current`

## Theming

Dark token set added alongside light in `src/styles/tokens.ts`; a `data-theme` attribute on the root drives the CSS-var flip; preference persists across boots. The tokens↔global.css sync test is extended, not bypassed. The minimal-upscale styling pass rides on token adjustments plus the new surface CSS — no per-component snowflakes.

## Active-slide beacon

In every non-presentation view, the active frame/slide carries a persistent, subtle, token-driven marker. Exact treatment lands during the styling pass with the operator in the loop.

## Settings drawer (v1, thin)

Theme toggle (same control as the cluster), motion preference, room to grow. Exists chiefly to establish the mark-as-handle mechanic.

## Process notes

Deliberate experiment for this slice: no TDD; subagent-delegated build from a tight plan; tests authored after the build against observed behavior; then a double review pass (code review + spec review) and a two-tab browser evidence loop (operator port 5194, agent port 5193).
