---
kind: roadmap
status: living
updated: 2026-07-18
---
# Roadmap

## Last Turn

Freight docked: video joined images and audio as proven cargo, the compression posture settled (WebP / AAC / H.264 on the bench, the ×4/3 base64 surcharge), and the exported artifact weighs its own crates live — the doctrine lives in [decks/README](../decks/README.md).

## Next Turn

Suggested: **O1 — sound `src/canvas` internals**. It finishes the active cohesion thread, and the dead-export census experiment is purpose-built for it. Swap in any option below at warp — by argument, mood, or coin flip.

## Options

The indexed menu of near-term work, each tagged to its milestone. Turns are drawn from here; weave adds, retires, and re-ranks options as sessions land.

- **O1 (M0) — Sound `src/canvas` internals.**
  `Canvas.tsx`, `RouteGraph.tsx`, and the small `src/renderers` — the last unsounded clusters after the canvasUtils dissolution.

- **O2 (M1) — Excalidraw authoring surface.**
  Embed `@excalidraw/excalidraw` (MIT, React 17–19 peer deps) as a dev-only summoned surface on the app side of the presentation-purity seam. Drawings persist as committed per-slide JSON sidecars through a sibling of the `deckLayoutDevPlugin` writeback; the agent reads a drawing as spec and authors the real slide in code (service-overview is the target register). The editor never ships in any artifact; same pointer-event fencing the deck contract prescribes.

- **O3 (M0) — Derive camera targets instead of storing them.**
  `viewportTargets` and per-frame targets are pure projections `commitLayout` recomputes on every layout change; deriving by memo deletes the stored-copy invariant. Two decisions ride along — whether deck-authored targets stay a kept capability, and whether resize staleness gets fixed. Needs its own browser-evidence pass.

- **O4 (M2) — Scatter persistence posture.**
  The tactile canvas invites setting slides aside like papers on a dining table, but each boot should load decks organized, stacked, and searchable. Decide whether temporary scatter survives a restart — layout persistence may become opt-in or session-scoped.

## Milestones

High-level and concise; detail lives in the options above.

| #   | Milestone       | Scope                                                                                                                                                        |
| --- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M0  | Cohesion        | Every module taxonomy-true and sounded; stored state either derived or defended.                                                                             |
| M1  | Authoring power | Real presentations shipped routinely; drawing-as-spec input; a reusable slide/style library decks opt into (the `definitions.map(...)` sugar is the embryo). |
| M2  | Scale posture   | Viewport culling, zoom-aware LOD, scatter persistence — the feature-era prerequisites.                                                                       |
| M3  | Control surface | An operator design pass on chrome and palette (both a hodgepodge of one-shotted feature sets), then presenter controls.                                      |
| M4  | Reach           | Capture exports (image, PDF, video) and search-driven cross-deck reuse, if the live artifact earns them.                                                     |

## Ideas

Feature seeds, not yet thought through; weave promotes one to an indexed option when it turns near-term.

- **Scale rendering** — viewport culling (presence) and zoom-aware content LOD (fidelity). Today every visible slide renders its full live component at all scales (46 today) while buried stacked slides skip React content entirely. Feature-era prerequisites, not an immediate slice.

- **Default deck** — the canvas scene leads with the alphabetically-first deck folder; `DEFAULT_DECK_ID` governs only the `?deck=` fallback and export default. Decide whether the default deck should lead the canvas scene.

- **Presenter controls** — slide route, viewport, progress, and live edit hooks without crowding the canvas scene. The numbered ribbon and presenter rail were tried and retired; the chain graph is the current answer to route visibility.

- **Playwright as validation surface** — a real browser the agent drives deterministically: screenshots as shared evidence, scripted gestures as repeatable access patterns. Could displace much of the jsdom/Vitest weight and give operator and agent one fast design language for "show me it works." The in-page probe pattern in AGENTS.md is the seed; the in-app Browser pane's limits are the motivation.
