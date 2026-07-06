---
kind: loom-config
status: living
updated: 2026-07-06
---
# warp - how we open work here

Orient from `docs/roadmap.md` `## Now`, then pull module docs only when the task touches them.

Ad-hoc product work branches from `master` as `feature/<slug>`. Use a worktree one level up at `../shuttle-worktrees/<slug>`, and work inside that checkout after it is created.

Creative or feature work starts with the brainstorming skill before implementation. Keep the first self-demo concrete: build a real browser presentation experience, then extract framework surfaces only after repeated use proves the shape.

When executing an approved spec and plan, prefer subagent-driven development. The orchestrator stays in the high-level frame: divide the plan at the smallest useful integration seam, dispatch subagents with enough neighboring context to avoid churn, and review where outputs meet.

Start by experimenting with one to three plan tasks per subagent. Use single-task agents for risky or isolated changes; group adjacent tasks when the same files, concepts, or tests need to stay in one head. Reserve adversarial review for larger integration seams rather than forcing a full review loop around every tiny step.

Once the app exists, treat the live browser preview as the shared design surface. Run it, inspect what rendered, and revise against the artifact itself.

## Experiments

- Let weave file only concrete, testable workflow experiments here; retire them after they either become deterministic scripts or stop helping the next session start cleanly.
