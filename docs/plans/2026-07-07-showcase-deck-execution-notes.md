---
kind: review
status: living
updated: 2026-07-07
---
# Showcase deck — execution notes & model-variant results

Retro for executing [2026-07-07-showcase-deck.md](2026-07-07-showcase-deck.md) via subagent-driven
development, with deliberately varied model tiers per scene to feel out a cost/compute/outcome
sweet spot (the experiment `.loom/warp.md` invites). Captured for the next `weave` RSI pass.

## Shape that ran

- **Phase A (preamble)** — one `sonnet` implementer, serial, on the feature branch. Froze the shared
  surfaces (matchMedia mock, reduced-motion hook, `index.ts` wiring, deck-shape test, stubs). Green
  first try, no tsconfig change needed (`decks` already in the root tsconfig `include`).
- **Phase B (scenes)** — five implementers in parallel, one per scene, **files-only protocol**: each
  wrote only its own files, verified with a *scoped* vitest run, and did **not** commit or run
  `tsc -b`. Orchestrator then ran the full gate once and committed each scene serially.
- **Phase C** — full `npm run build` + `vitest run` (24 files / 94 tests green) and a live browser
  pass on port 5188: all five scenes render; model recomputes ($3,225→$79,497 at 20%/mo); token hue
  var 220→120; data cohort toggle drops the series and updates the `aria-live` readout; field canvas
  mounts; no console errors.

## Model-variant results (the successful files-only run)

| Task | Scene | Model | Result | Tool calls / wall-time | Notable |
|---|---|---|---|---|---|
| B1 | ThesisTitle | haiku | DONE, 2 tests | 15 / ~67s | Ran `tsc -b` despite an explicit "don't" — literal but harmless. Verbatim otherwise. |
| B2 | CompoundingModel | sonnet | DONE, 3 tests | 29 / ~186s | **Caught a plan bug:** `getByLabelText("Monthly rate")` matched the whole label incl. the value `<span>` → added `aria-label` on inputs. Slowest/most calls (5 files). |
| B3 | ExplorableData | opus | DONE, 2 tests | 7 / ~55s | Cleanest: fewest calls, no deviations, strict constraint adherence. |
| B4 | TokenPlayground | haiku | DONE, 2 tests | 16 / ~79s | Independently hit the same label bug as B2, added `aria-label`s. Clean. |
| B5 | GenerativeField | sonnet | DONE, 2 tests | 17 / ~92s | **Caught a plan bug:** jsdom `getContext('2d')` returns `null`, so the RAF-teardown test could never pass → added a self-contained canvas-context stub in its own test file. |

### What the spread taught

- **Every defect the agents found was in my plan's *test* code, not the implementation** — and the
  fully-specified plan meant even `haiku` produced correct components. The differentiator was
  *judgment on the test harness*, not code generation.
- **haiku** faithfully executes fully-specified, mechanical, small-surface tasks (the two I gave it
  were the most mechanical scenes) — but is more literal (ran a forbidden command; needed the plan's
  test spelled out). Good default for clearly-bounded work.
- **sonnet** independently diagnosed and fixed two distinct latent test flaws (label matching, jsdom
  canvas) with correct minimal fixes — the sweet spot for scenes carrying real logic + test nuance.
- **opus** was the *most efficient* here (7 tool calls, no thrash) on a moderately complex scene, and
  in the earlier failed round was the only agent that **refused to fabricate** against a broken base
  rather than inventing files — a safety property worth paying for on higher-stakes tasks.
- **Caveat on "reasoning levels":** the `Agent` tool exposes only a **model** lever, not an
  independent reasoning/effort knob (that lives on `Workflow`). So this experiment varied *model tier*
  only; "reasoning level" was approximated via prompt prescriptiveness and is not cleanly isolated.

## Harness findings (the expensive lesson)

- **`isolation: worktree` on the `Agent` tool is unreliable in a nested-worktree session.** Dispatched
  five isolated agents from `feature/showcase-deck @ b8408ec`; they came up on *inconsistent* bases —
  one correct (`b8408ec`), one on an unrelated old commit (`4496d5c`, no `decks/` at all), and one
  ran in the *shared* worktree and left partial files behind. Root cause appears to be that the
  isolated worktree branches from the **main checkout's HEAD**, not the calling session's feature
  branch. `opus` (B3) caught it by refusing to fabricate; the rest were stopped and cleaned up.
  - **Mitigation that worked:** no isolation + the files-only protocol above (disjoint files, no
    commit, no `tsc -b`, scoped vitest), then serial integration by the orchestrator. Zero conflicts.
- **A plan/spec handed to worktree subagents must live *inside* the worktree.** The plan was first
  written to the main checkout path and the first Phase-A agent (correctly) reported BLOCKED because
  it couldn't see it. Committing it on the feature branch fixed it.
- **Two independent scenes with slider `<label>`s wrapping a value `<span>` both needed `aria-label`s**
  for `getByLabelText` — worth encoding in the plan template next time rather than rediscovering per
  scene.
