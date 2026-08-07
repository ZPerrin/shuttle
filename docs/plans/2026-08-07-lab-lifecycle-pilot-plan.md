---
kind: plan
status: living
updated: 2026-08-07
---
# The Lab lifecycle pilot

## Scope

Make The Lab's shared test-bench chrome and Visual Attention experiment own
their disposable work only while their slide instance is active. This is P1h
of [the lifecycle rollout](2026-08-07-lifecycle-rollout-plan.md): TestBench's
frame shortcut, `ChromeHotkeyScope`, and `useChromeDrag`; then
`AttentionLayer` and `VisualAttentionSlide`.

## Non-goals

Do not change the lifecycle API, host/canvas rules, Lab's two-pane layout,
per-pane tuning, visual design, chrome product behavior, or introduce a
generic renderer/store/culling layer. Do not share scene-local tuning or
attention state between canvas and presentation.

## Implementation slices

1. Pass lifecycle activity from Lab slide hosts into TestBench and chrome
   consumers. Bind the frame's window shortcut and Chrome hotkeys only while
   active. On inactivity, clear hover ownership and terminate an in-flight
   chrome drag, including pointer capture, window listeners, rAF/timeout, and
   rendered drag state.
2. Make `AttentionLayer` create WebGL/context resources, animation work,
   low-power polling, resize observation, and visibility handling only while
   active; dispose all of them on inactivity and unmount. Preserve its blank
   fallback when WebGL is unavailable.
3. Gate `VisualAttentionSlide` resize, mutation, external-tab, and disposable
   attention interaction work by activity. Inactivity clears transient pointer
   paths/hover focus without changing local tuning.

## Acceptance criteria

- Two mounted instances have one effective keyboard/drag owner; a covered
  instance cannot retain stale hover or an in-flight gesture.
- An inactive attention pane has no live rAF, interval, observer, visibility
  listener, or WebGL allocation. Reactivation recreates the visual without a
  blank fallback when WebGL is available.
- Existing TestBench and Lab interactions retain their active-scene behavior.
- Focused tests cover active-to-inactive transfer and StrictMode-style cleanup;
  browser evidence, if available, confirms no accumulating GL contexts.

## Validation and integration

Run focused Vitest suites for TestBench, chrome drag, and The Lab, then the
relevant broader gate at integration. Inspect the implementation diff for the
bounded source/test scope before cherry-picking. Safari-only gesture behavior
remains operator-browser evidence.
