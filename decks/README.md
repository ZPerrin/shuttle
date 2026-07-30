---
kind: readme
status: living
updated: 2026-07-25
---
# Decks

Each `decks/<id>/` folder is a shareable Shuttle deck. The durable authoring
truth lives beside the deck source:

- `deck.meta.json` names the deck.
- `index.ts` exports the deck's slides, viewport targets, and route.
- `slides/` holds slide components, styles, and tested plain TypeScript logic.
- `deck.drawing.json` and `deck.drawing.svg`, when present, are the committed
  drawing sidecars: editable source plus shipped face.
- `deck.export.json`, when present, describes cargo packing at export.
- `deck.layout.json` is machine-written local layout state, gitignored, and safe
  to delete to reset.

Create decks and slides through the in-app Create surface (`N`) or from
`webapp/`. On the canvas, hover a deck or slide to append a slide there; leave
the pointer over empty canvas to create a new deck.

```bash
npm run new -- deck "<name>"
npm run new -- slide <deck-id> "<name>" --template blank|test-bench|diagram --brief "..."
```

Both paths stamp files immediately. There is no draft state; git is the undo
and review boundary. New decks are stamped as user-authored and deletion-allowed;
missing or malformed ownership fails closed as protected.

Shipped demo decks are Shuttle-authored protected content. Each carries
`ownership.author = "shuttle"` and `ownership.deletion = "protected"` in
`deck.meta.json`, and the shipped roster is explicit in
`webapp/src/decks/ownership.ts`. Create and CLI slide appends refuse those decks
until per-slide ownership exists, so UI-authored content is never stranded inside
protected demo material.

Conversational authoring works too: ask an agent for a new deck from scratch, or
name one of the shipped demos below as the pattern to copy. The result should
still be ordinary deck files under `decks/<id>/`, ready to review in git.

Slides are authored as 960x540 web surfaces that also render fullscreen in the
Presentation Scene. Keep slide CSS scoped to the deck, keep assets local, and
treat external network calls as incompatible with a single-file export.

Agent-facing mechanics live in [AGENTS.md](../AGENTS.md). Shared vocabulary
lives in [docs/taxonomy.md](../docs/taxonomy.md).

## Shipped Demo Decks

- [Clockwork](clockwork/README.md) - SVG kinematics and tested mechanical math.
- [Drawn Overview](drawn-overview/README.md) - the public demo map, authored as a
  committed drawing with cross-deck drill-down.
- [Spectra](spectra/README.md) - generative visuals, WebGL, and motion.
- [The Lab](the-lab/README.md) - the two-pane A/B test bench for visual and chrome
  experiments.
- [Facet](facet/README.md) - linked model-analysis controls across several views.
- [Freight](freight/README.md) - local cargo, packing settings, and single-HTML
  export readouts.
- [Websites](websites/README.md) - responsive, interactive websites rendered
  inside slides, beginning with a contemporary long-scroll editorial story.
