/**
 * Pure step logic for a drill-down run (a bound diagram element's designated
 * corridor of slides). Ported up from `DrilldownModal.move()` so the dev
 * canvas scene and the exported artifact's presentation host drive one
 * implementation instead of two — see `docs/specs/2026-07-24-final-polish-spec.md`
 * P6. Neither host's React/DOM specifics belong here; each host owns turning
 * its own key events and `presentedSlideId`-style state into calls against
 * this reducer.
 */

export type DrilldownRunState = {
  /** Bound slide ids, in traversal order. */
  runSlideIds: string[];
  /** Current position in `runSlideIds`. */
  index: number;
};

/**
 * `"move"` when the run has a next slide to show; `"exit"` when the step
 * walked past either end — the caller's cue to pop back out to the diagram.
 * A distinct return kind (not a raw index) so a host can never mistake
 * "walked off the end" for an ordinary in-range move.
 */
export type DrilldownStep = { kind: "move"; index: number } | { kind: "exit" };

/**
 * Start a run at its first slide. Null for an empty run: a bound element
 * whose ids all failed to resolve has nothing to traverse, so the caller has
 * nothing to present and must not start a corridor at all.
 */
export function startDrilldownRun(runSlideIds: string[]): DrilldownRunState | null {
  return runSlideIds.length > 0 ? { runSlideIds, index: 0 } : null;
}

/**
 * Step the run by `delta` (the modal's `move()`, ported verbatim). Past
 * either end of `runSlideIds` — forward past the last slide, or backward
 * past the first — the corridor has nothing left to show, so the step
 * reports `"exit"` rather than clamping: the diagram is both ends of the
 * corridor.
 */
export function stepDrilldownRun(state: DrilldownRunState, delta: number): DrilldownStep {
  const next = state.index + delta;

  if (next >= state.runSlideIds.length || next < 0) {
    return { kind: "exit" };
  }

  return { kind: "move", index: next };
}

/**
 * What a raw key does while a run is active — the one table both hosts'
 * keydown handlers drive off, instead of each re-deriving its own
 * arrow/Space/PageUp/PageDown/Home/End/X/Escape mapping (the triplication a
 * P6 review flagged: `CanvasScene`'s local switch, its `drilldownCommandOverride`,
 * and `PresentationApp`'s own switch had all drifted). `"walk"` steps the
 * run by `delta`; `"exit"` pops back to the diagram; `"block"` swallows the
 * key without doing anything — Home/End (no jump-to-first/last affordance,
 * ported from the modal) and ArrowUp/ArrowDown (a corridor is a corridor:
 * no vertical navigation exists mid-run, matching the artifact host's
 * always-inert default). `null` means "not a run key" — the host's own
 * general keymap (or nothing) handles it.
 */
export type DrilldownKeyAction = { kind: "walk"; delta: 1 | -1 } | { kind: "exit" } | { kind: "block" };

export function drilldownKeyAction(key: string, shiftKey: boolean): DrilldownKeyAction | null {
  switch (key) {
    case "ArrowRight":
    case "PageDown":
      return { kind: "walk", delta: 1 };
    case "ArrowLeft":
    case "PageUp":
      return { kind: "walk", delta: -1 };
    case " ":
      return { kind: "walk", delta: shiftKey ? -1 : 1 };
    case "Home":
    case "End":
    case "ArrowUp":
    case "ArrowDown":
      return { kind: "block" };
    // Escape alone pops out. X was briefly an exit too, from a misheard
    // dictation of this contract; it is the export palette's key everywhere
    // else, and a corridor is not a reason to take it away.
    case "Escape":
      return { kind: "exit" };
    default:
      return null;
  }
}
