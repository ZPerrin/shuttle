---
kind: readme
status: living
updated: 2026-07-12
---
# AGENTS

## Operator Communication

- The operator dictates most messages. Expect transcription artifacts: misspelled or soundalike words ("work tree" for worktree, "Laud" for LOD, "weave" homophone slips), dropped punctuation, and run-on phrasing. Interpret by intent, fill the gaps from project context, and only ask when a plausible reading genuinely can't be picked.

## Agentic Guidelines

- Treat the browser preview as the shared design surface: for visual work, run the app and iterate against what is actually on screen.
- Preserve the hybrid authoring model: a declarative deck outline for flow and camera paths, code components for expressive scenes.
- When a graphical bug resists fixes, stop tooling and ask the operator for the exact repro gesture — the discriminating observation localizes faster than another round of instrumentation.

## Agentic Validation

- Visual completion requires evidence from the browser surface, not just passing code checks.
- Before verifying against "the running server," identify it: enumerate listening ports, resolve each PID's working directory, and confirm the served checkout matches the branch under edit.
- Prefer DOM and console evidence (`read_page`, targeted JS assertions) over screenshots — screenshots time out while a live canvas animates.
- Gate code changes from the active worktree root with both `npx tsc -b` and `npm test` before pushing.
- Test animated camera math with a controlled `requestAnimationFrame` clock; keep App-level assertions synchronous through the reduced-motion seam.
- Use stylesheet contract tests for layout and motion invariants that jsdom cannot compute.
- For camera and drag behavior, open a fresh addressed state and keep each browser scenario self-contained.
