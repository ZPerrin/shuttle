---
kind: readme
status: living
updated: 2026-07-25
---
# The Lab

The Lab is Shuttle's two-pane A/B prototyping deck. Each slide uses the shared
test-bench frame to compare two treatments with pane-local settings and theme
toggles.

For a user, it demonstrates rapid visual comparison: attention fields, rail and
shelf chrome, and projection-card treatments can be tuned side by side without
leaving the presentation surface.

For an agent, it demonstrates the `TestBenchSlide` pattern. The reusable frame
lives in `webapp/src/slides/`; each experiment lives in this deck under its own
component and CSS prefix. Stamp a new bench with:

```bash
npm run new -- slide the-lab "<name>" --template test-bench --brief "..."
```

Then replace the stub experiment, keep settings grouped by what they control,
and tighten the stamped `searchText`.
