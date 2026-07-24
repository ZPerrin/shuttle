# Development

Orientation for working in this repo.

## Dev setup

```bash
npm install
npm run dev
```

## The gate

```bash
npm run gate
```

Runs `tsc -b`, `biome check`, and `vitest run`, in that order. A change isn't
done until this passes clean — it's the harness, not a suggestion.

## Working on decks

Decks are the product's own argument for what the canvas is good for. See
[decks/README.md](decks/README.md) for the shape of a deck, the authoring
conventions, and the `rowDeckContent` helper most decks build on.

## The docs

- [docs/charter.md](docs/charter.md) — what Shuttle is and why
- [docs/taxonomy.md](docs/taxonomy.md) — the vocabulary; grep it before naming
  anything new
- [docs/roadmap.md](docs/roadmap.md) — what's next

Specs and plans for larger changes live in `docs/plans/` (and `docs/specs/`, created on first use).
