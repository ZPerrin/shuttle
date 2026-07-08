---
kind: loom-config
status: living
updated: 2026-07-08
---
# warp - how we open work here

Start on a fresh feature branch like `feature/<slug>` - slug derived from the skill call.

`worktree = harness` opens each worktree on a harness-named `claude/<worktree-name>` branch, which does not match this convention. When warp finds the current branch is a harness default (`claude/*`) rather than `feature/<slug>`, rename it before the first commit — `git branch -m feature/<slug>` — so the convention holds. If work has already started on the non-conforming branch (as in the deck-packaging session), flag the divergence at open and offer to rename.

When executing an approved spec and plan, prefer subagent-driven development. The orchestrator stays in the high-level frame: divide the plan at the smallest useful integration seam, dispatch subagents with enough neighboring context to avoid churn, and review where outputs meet.

We've found that sonet 5 medium can handle 2-3 tasks fairly well - feel free to experiment with and keep track of alternative combinations.  The goal here is to feel out a sweep spot for cost/compute/outcome.

Use single-task agents for risky or isolated changes; group adjacent tasks when the same files, concepts, or tests need to stay in one head. Reserve adversarial review for larger integration seams rather than forcing a full review loop around every tiny step.

Start the app, once it's up treat the live browser preview as the shared design surface. Run it, inspect what rendered, and revise against the artifact itself.

## Experiments

- On Windows, run Loom Bash helpers through WSL-style `/mnt/c/...` paths; if the sandbox blocks Bash, escalate the exact helper command instead of debugging the scripts first.
- Gate implementer and verify passes on `tsc -b && vitest run` together, not vitest alone: this repo's TS project references let a change pass vitest while `tsc -b` fails (e.g. TS6307 when `vite.config.ts`, governed by `tsconfig.node.json`, imports from `src/`). If a build-tooling file starts importing `src/`, add it to that project's `include` in the same step.
- The Chrome-based browser preview cannot reproduce Safari-specific limits (e.g. `history.replaceState` ~100/10s throwing during a drag). For fixes touching rapid history/storage APIs, name the browsers and encode the frequency contract in a jsdom regression rather than trusting a single-browser manual repro.
- When dispatching a subagent to delete a shared module, tell it to grep for every importer and realign them, not a fixed file list — deleting `workbenchStory` had a third coupled test (`DomSceneRenderer`) the plan's file list missed.
- Pin the worktree's preview to a dedicated non-default port in `.claude/launch.json` (5188 worked); the Vite default 5173/5174 collided with the operator's own dev servers running from the main checkout.
- Enforce `branch_convention` at warp open: the harness worktree setting created a `claude/<name>` branch, not `feature/<slug>`. Next warp, check the current branch first and `git branch -m feature/<slug>` before any commit when it is a `claude/*` default; if commits already exist, surface the mismatch to the operator rather than silently proceeding.
- For parallel subagent implementation, do NOT use the `Agent` tool's `isolation: worktree` here — it branched five sibling agents from inconsistent/wrong bases (one on an unrelated old commit with no `decks/`, one in the shared worktree). Instead: freeze shared surfaces in a serial preamble, then dispatch a files-only fan-out (each agent writes only its own disjoint files, runs a *scoped* vitest, and does NOT `git add`/`commit`/`tsc -b`); the orchestrator runs the full `tsc -b && vitest run` gate once and commits each unit serially. Ran with zero conflicts across five scenes.
- Any plan/spec handed to subagents must be committed INSIDE the worktree before dispatch — a plan written to the main checkout path was invisible to the worktree agents (first Phase-A agent correctly reported BLOCKED).
- `vitest run` from the MAIN checkout descends into `.claude/worktrees/*` and double-counts (190 vs 95 tests) when a nested worktree exists. Gate on the branch's own worktree, or add a `test.exclude` for `**/.claude/worktrees/**` in `vite.config.ts` so main-checkout runs are honest.
- Subagent model-tier heuristic that worked: `haiku` for mechanical, fully-specified tasks (literal — one ran a forbidden command); `sonnet` for logic + test-harness judgment (caught two latent plan-test flaws); `opus` for ambiguous/high-stakes (most efficient, and refused to fabricate against a broken base). The `Agent` tool exposes only a model lever, not a reasoning/effort knob (that's `Workflow`-only).
- Pre-empt these RTL/jsdom gotchas in plan test code (rediscovered per-scene this session): a slider `<input>` wrapped in a `<label>` that also holds a value `<span>` needs an explicit `aria-label`, or `getByLabelText` matches the whole label text; a `<canvas>` scene needs a `getContext('2d')` stub because jsdom returns `null`; `ResizeObserver` is undefined in jsdom so guard it with `typeof`.
- For animated-camera (or any rAF tween) work, split the test seams: unit-test the tween in its hook with a fake rAF clock (queue + manual timestamp advance), and run App-level integration tests under a `prefers-reduced-motion: true` matchMedia mock so position assertions stay synchronous. Pattern lives in `useViewportController.test.ts` / `App.test.tsx`.
- Vite HMR that live-patches new hooks into a mounted App leaves persistent "change in the order of Hooks" errors in the preview console buffer — they survive reload and console.clear(). Before treating as a real defect, verify on a fresh preview session (preview_stop/start) and check vitest output for the same warning; this session both were clean.
- CSS-contract string tests (the `globalCss.test.ts` read-the-stylesheet pattern) are the working seam for layout/motion invariants jsdom can't compute — scene overflow, media-query stacking, animation presence. Co-locate them in the scene's existing test file.
- preview_eval races: a dispatched keydown re-renders asynchronously, so query DOM in a delayed Promise, not synchronously after dispatch; and `location.href = ...; setTimeout(...)` runs the timeout in the dying document — navigate first, then interact in a separate eval.
- Files-only fan-out refinement that kept 4 parallel agents conflict-free: when planning, consolidate ALL shared-surface writes (global.css + its contract tests, App.tsx wiring) into one orchestrator-serial integration task, so fan-out tasks are disjoint by construction rather than by agent discipline.
- Model-tier results this session: haiku nailed a fully-literal 4-file edit when the prompt inlined exact insertion snippets and allowed exactly one command; sonnet implementers needed zero re-dispatch when the plan embedded verbatim code; ONE opus adversarial review at the integration seam found a real runtime state-desync bug (activeFrameId surviving its stop's removal) that 160 green tests plus a manual preview walk both missed. Keep paying for exactly that one seam review.
- The pinned preview port can collide with a SIBLING chat session's server, not just the operator's dev servers — 5188 was taken; this worktree now pins 5189. At warp open, check the pinned port is free and bump per-worktree before starting.
- Scripting the preview camera: rapid plain-key zoom dispatches stall against in-flight eased camera flights; drive zoom with WheelEvent on `.canvas-shell` (gesture path, immediate) in preview_eval instead of repeated `=` keydowns.
- New docked bottom overlays must join the `.workbench-dock` flex column (contract-tested in globalCss.test.ts) — fixed bottom offsets ride up behind the chrome whenever it wraps taller.
- A vitest run can report a failed test FILE with zero failed tests (worker teardown flake, seen once with the dev server running); re-run before investigating.
