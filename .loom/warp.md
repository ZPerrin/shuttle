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

