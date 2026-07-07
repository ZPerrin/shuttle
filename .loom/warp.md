---
kind: loom-config
status: living
updated: 2026-07-06
---
# warp - how we open work here

start on a fresh feature branch like `feature/<slug>` - slug dirived from the skill call.

Creative or feature work starts with the brainstorming skill before implementation. Keep the first self-demo concrete: build a real browser presentation experience, then extract framework surfaces only after repeated use proves the shape.

When executing an approved spec and plan, prefer subagent-driven development. The orchestrator stays in the high-level frame: divide the plan at the smallest useful integration seam, dispatch subagents with enough neighboring context to avoid churn, and review where outputs meet.

Start by experimenting with one to three plan tasks per subagent. Use single-task agents for risky or isolated changes; group adjacent tasks when the same files, concepts, or tests need to stay in one head. Reserve adversarial review for larger integration seams rather than forcing a full review loop around every tiny step.

Once the app exists, treat the live browser preview as the shared design surface. Run it, inspect what rendered, and revise against the artifact itself.

## Experiments

- For ad-hoc MVP turns, start from the live browser state and ship the smallest visible slice before expanding into durable docs or broader plans.
- On Windows, run Loom Bash helpers through WSL-style `/mnt/c/...` paths; if the sandbox blocks Bash, escalate the exact helper command instead of debugging the scripts first.
- When a feature-distillation branch is entirely uncommitted, say "handoff only" early in weave and stage durable docs separately from the code delta.
- For URL-addressable visual state, add one regression that reconstructs the exact browser URL before relying on a live browser smoke test.
