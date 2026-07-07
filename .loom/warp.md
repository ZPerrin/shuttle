---
kind: loom-config
status: living
updated: 2026-07-06
---
# warp - how we open work here

Start on a fresh feature branch like `feature/<slug>` - slug derived from the skill call.

When executing an approved spec and plan, prefer subagent-driven development. The orchestrator stays in the high-level frame: divide the plan at the smallest useful integration seam, dispatch subagents with enough neighboring context to avoid churn, and review where outputs meet.

We've found that sonet 5 medium can handle 2-3 tasks fairly well - feel free to experiment with and keep track of alternative combinations.  The goal here is to feel out a sweep spot for cost/compute/outcome.

Use single-task agents for risky or isolated changes; group adjacent tasks when the same files, concepts, or tests need to stay in one head. Reserve adversarial review for larger integration seams rather than forcing a full review loop around every tiny step.

Start the app, once it's up treat the live browser preview as the shared design surface. Run it, inspect what rendered, and revise against the artifact itself.

## Experiments

- On Windows, run Loom Bash helpers through WSL-style `/mnt/c/...` paths; if the sandbox blocks Bash, escalate the exact helper command instead of debugging the scripts first.
