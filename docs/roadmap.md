---
kind: roadmap
status: living
updated: 2026-07-25
---
# Roadmap

Pinned releases are minor contracts. Patch releases nest beneath them (`0.1.x`,
`0.2.x`) without pulling the next minor's scope forward.

## Last Turn

The release state moved forward: Pages is live for Drawn Overview,
metadata-gated authored-content deletion landed, and the history rewrite has a
decided scope, runbook, and policy but waits for final freeze before execution.
The docs weft also exposed a harness regression: `loom.toml` still requested
turn headings that the roadmap no longer carried, so the Loom restoration is now
the active turn.

## Next Turn

**0.1.0-H1 - finish the Loom harness restoration.** Apply the approved retune,
run doc-scan, doc-slicer, and doc-linter, then confirm SessionStart carries
`Last Turn`, `Next Turn`, `Options`, and `Module Map` without pulling full
release sections into startup context.

Then, at release freeze: **0.1.0-R1 - execute the decided history rewrite.** If
freeze has not been called and the harness is restored, the remaining release
decision is **0.1.0-D1 - community-file posture**.

## Options

The active turn menu mirrors the release truth below. Pages proof and the
metadata-gated deletion pass are done; weave keeps completed work in Ready Scope
rather than in this menu.

- **0.1.0-H1 - Loom harness restoration.** Restore the turn headings, startup
  slice, and warp/weave maintenance contract without reverting the numbered
  release roadmap.
- **0.1.0-R1 - History rewrite execution at freeze.** Scope, runbook, and policy
  are decided; do not execute until final release freeze, then run the agreed
  rewrite, force-push, and clone/worktree refresh plan.
- **0.1.0-D1 - Community-file posture.** Decide whether `CONTRIBUTING.md` and
  `CODE_OF_CONDUCT.md` belong in `0.1.0`; if not, leave them out deliberately.
- **0.2.0-P1 - Slide ownership, lifecycle, and culling.** Start the time-boxed
  ownership investigation once `0.1.0` closes.

## 0.1.0 - Initial Release

**Status: release preparation.**

### Ready Scope

- Browser-native presentations authored on the Canvas Scene and played fullscreen
  in the Presentation Scene.
- App and CLI Create flows for blank, test-bench, and diagram slides.
- Committed deck drawings with cross-deck drill-down.
- Single-file deck artifacts and shipped demo decks that double as examples.
- Diagram authoring with explicit persistence: **Save to deck** commits without
  leaving, and **Preview** commits then exits. Autosave is not part of `0.1.0`.
- Pages-hosted Drawn Overview is live from the prepared workflow and README
  route.
- Projection-card treatment, the Lab demonstration against live alternatives,
  spatial navigation, smooth transitions, and overview framing are validated.
- CORS hardening for every `/__shuttle/*` write endpoint is closed.
- Initial metadata-gated authored-content deletion is in place: protected demo
  decks fail closed, user-authored stamped content can be deleted, and git
  remains undo for the `0.1.0` pass.
- Open-source hygiene baseline is in place: MIT license, package metadata, Node
  24 engine, security posture, Biome gate, and CI workflow.

### Final Release Decisions

1. **History rewrite execution.** Scope, runbook, and policy are decided.
   Execute only at final release freeze: confirm target refs and backup refs,
   perform the coordinated rewrite and force-push, then refresh clones and
   worktrees. Until freeze, do not churn history.
2. **Community-file posture.** Decide whether `CONTRIBUTING.md` and
   `CODE_OF_CONDUCT.md` belong in `0.1.0`; if not, leave them out deliberately.

### 0.1.x

Reserved for narrow fixes against `0.1.0`; no feature bundle is precommitted.

## 0.2.0 - Lifecycle And Authoring Follow-Through

**Status: begins after `0.1.0`.**

### Priority 1: Slide Ownership, Lifecycle, And Culling

Time-box the investigation before refactoring:

1. Characterize when `CanvasScene` and `PresentationScene` independently mount
   the same `slide.content`, including stacked, unstacked, presented, and
   offscreen states.
2. Define the runtime contract: shared session/domain state, scene-local view
   state, disposable interaction state, persisted state, and which scene owns
   effects.
3. Specify culling and inactivity semantics for hidden canvas slides, media,
   animation loops, WebGL, observers, focus, and accessibility.
4. Add cross-scene continuity and active-owner tests, then migrate in stages:
   `DiagramSlide` first, effectful/media slides next, remaining stateful slides
   last.
5. Decide from evidence whether Shuttle keeps an explicit dual-instance contract
   or moves toward one live instance with a canvas proxy.

The `0.1.0` committed-SVG handoff synchronizes one proven diagram symptom; it
does not settle slide ownership, lifecycle, or culling.

### Follow-Through Queue

- **Excalidraw template polish.** Optionally align the author overlay to the
  presentation letterbox. A context-menu binding entry still requires an
  upstream patch or maintained fork.
- **Derive camera targets.** Remove stored target projections, decide whether
  deck-authored targets remain, and fix addressless resize staleness with
  browser evidence.
- **Scatter persistence posture.** Decide whether temporary canvas scatter
  survives restart or becomes opt-in/session-scoped.
- **Rail-shelf validation.** Cover surface toggles, keymap, theme persistence,
  drag write-back, prime animation, layout persistence/reset, drawer depth, and
  strip alignment.
- **Shareable lab state.** Make bench tint and tuning URL-addressable after the
  cross-scene ownership contract is explicit.
- **Deletion follow-through.** Build on the narrow `0.1.0` delete/un-author pass
  with richer persistence, recovery, and management only where real use
  demonstrates the need.
- **Seamless post-create navigation.** Investigate dynamic deck/module discovery
  or an equivalent authoring architecture so newly created decks and slides can
  appear without a full-page reload; keep the current reload for `0.1.0`.
- **Canvas selection.** Pair marquee selection with deletion follow-through;
  first relocate empty-canvas mouse pan to explicit pan gestures.
- **Pre-OSS structural draw-down.** Decompose `CanvasScene` and `App.test`,
  consolidate deck-focus state and search ownership, split the remaining
  `ChromeSystem` component surface, and derive layout constants including
  `APP_CHROME_SAFE_AREA`.

### 0.2.x

Reserved for narrow fixes against `0.2.0`; later minor work remains unpinned.

## Unpinned Ideas

- Zoom-aware content level of detail after lifecycle/culling ownership is
  explicit.
- Presenter controls: route, viewport, progress, and live edit hooks without
  crowding the Canvas Scene.
- Cross-deck composition beyond drill-down's borrowed-slide packaging.
- One geometry for cards and presentation, only if the measured card/fullscreen
  mismatch becomes a live class of bugs.
- Playwright as a deterministic validation surface around the address contract
  and `window.__shuttle` probe.
