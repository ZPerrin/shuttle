---
kind: roadmap
status: living
updated: 2026-07-25
---
# Roadmap

Pinned releases are minor contracts. Patch releases nest beneath them (`0.1.x`, `0.2.x`) without pulling the next minor's scope forward.

## 0.1.0 — Initial release

**Status: release preparation.**

### Planned shipped scope

- Browser-native presentations authored on the Canvas Scene and played fullscreen in the Presentation Scene.
- App/CLI Create flows for blank, test bench, and diagram slides; committed deck drawings with cross-deck drill-down.
- Single-file deck artifacts and example presentations that double as templates.

### Landed

- Safari diagram-preview zoom is smooth over blank and bound geometry. Canvas-owned pinch, coordinate-delegated hotspots, post-pinch clicks, and drag suppression are operator-ratified.
- Diagram authoring keeps explicit persistence: **Save to deck** commits without leaving, while **Preview** commits then exits. Visible A/B/P mnemonics, guarded hotkeys, and success/failure handling make that manual model discoverable; autosave is not part of `0.1.0`.
- The narrow committed-SVG session handoff keeps the mounted Canvas and Presentation diagram copies coherent after a successful nonempty save. It does not synchronize editor state or replace the `0.2.0` lifecycle investigation.
- The canonical Drawn Overview source, cross-deck bindings, single-file export path, Pages workflow, and README demo route are prepared. Repository-side Pages activation and first-deploy proof remain below.
- The selected Projection card treatment is promoted and validated: 7px bezel/corners, high drag lift, cursor-only hover, fixed opaque three-card stacks, and persistent active brackets. Spatial navigation, smooth cross-deck transitions, auto-expansion, and global-overview startup/reset framing are covered.
- CORS hardening for every `/__shuttle/*` write endpoint is closed.

### Final release pass

1. **History footprint decision.** Inventory oversized generated and binary history, then explicitly choose between a coordinated pre-release rewrite and accepting the current clone size for `0.1.0`. A rewrite requires agreed targets, recoverable references, a coordinated force-push, and clone/worktree refresh; do not perform it as casual cleanup.
2. **O6 — Enable and verify Pages.** Enable the prepared GitHub Actions/Pages source, run the first deployment, and verify the canonical Drawn Overview URL, workflow logs, and artifact behavior. Do not treat repository workflow files or the README link alone as deployment proof.
3. **Initial authored-content deletion.** Add a narrow first pass for deleting or un-authoring slides and decks that Shuttle can create, with git as undo. This is not a general content-management system.

### 0.1.x

Reserved for narrow fixes against `0.1.0`; no feature bundle is precommitted.

## 0.2.0 — Lifecycle and authoring follow-through

**Status: begins after `0.1.0`.**

### Priority 1 — O16: slide ownership, lifecycle, and culling

Time-box the investigation before refactoring:

1. Characterize when `CanvasScene` and `PresentationScene` independently mount the same `slide.content`, including stacked, unstacked, presented, and offscreen states.
2. Define the runtime contract: shared session/domain state, scene-local view state, disposable interaction state, persisted state, and which scene owns effects.
3. Specify culling and inactivity semantics for hidden canvas slides, media, animation loops, WebGL, observers, focus, and accessibility.
4. Add cross-scene continuity and active-owner tests, then migrate in stages: `DiagramSlide` first, effectful/media slides next, remaining stateful slides last.
5. Decide from evidence whether Shuttle keeps an explicit dual-instance contract or moves toward one live instance with a canvas proxy.

This is the highest-priority `0.2.0` cohesion work, not a pre-`0.1.0` full refactor. The `0.1.0` committed-SVG handoff only synchronizes one proven diagram symptom; it does not settle slide ownership, lifecycle, or culling.

### Follow-through queue

- **O2a — Excalidraw template follow-ups.** Optionally align the author overlay to the presentation letterbox. A context-menu binding entry still requires an upstream patch or maintained fork.
- **O3 — Derive camera targets.** Remove stored target projections, decide whether deck-authored targets remain, and fix addressless resize staleness with browser evidence.
- **O4 — Scatter persistence posture.** Decide whether temporary canvas scatter survives restart or becomes opt-in/session-scoped.
- **O5 — Rail-shelf validation.** Cover surface toggles, keymap, theme persistence, drag write-back, prime animation, layout persistence/reset, drawer depth, and strip alignment.
- **O9 — Shareable lab state.** Make bench tint and tuning URL-addressable; cross-scene ownership belongs to O16.
- **O12 — Deletion follow-through.** Build on the narrow `0.1.0` delete/un-author pass with richer persistence, recovery, and management only where real use demonstrates the need.
- **O12a — Seamless post-create navigation.** Investigate dynamic deck/module discovery or an equivalent authoring architecture so newly created decks and slides can appear without a full-page reload; keep the current reload for `0.1.0`.
- **O13 — Canvas selection.** Pair marquee selection with O12; first relocate empty-canvas mouse pan to explicit pan gestures.
- **O10 — Pre-OSS draw-down.** Continue the [2026-07-23 review](reviews/2026-07-23-pre-oss-codebase-review.md) after release: `CanvasScene`/F1 test decomposition, deck-focus and search ownership, the `ChromeSystem` split, and remaining license, Node 24, type-freeze, and wheel-over-card ratifications.

### 0.2.x

Reserved for narrow fixes against `0.2.0`; later minor work remains unpinned.

## Unpinned ideas

- **Scale rendering beyond O16** — zoom-aware content LOD after lifecycle/culling ownership is explicit.
- **Presenter controls** — route, viewport, progress, and live edit hooks without crowding the Canvas Scene.
- **Cross-deck composition** — build on drill-down's borrowed-slide packaging; decide whether borrowing appears on the canvas.
- **One geometry for cards and presentation** — use design-resolution contain-fit only if the measured card/fullscreen size mismatch becomes a live class of bugs; short-container queries remain the cheaper local fix.
- **Playwright as validation surface** — deterministic screenshots and gestures around the existing address contract and `window.__shuttle` probe.
