---
kind: readme
status: living
updated: 2026-07-18
---
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/shuttle-white.svg">
    <img src="docs/assets/shuttle-ink.svg" width="160" alt="Shuttle — a boat shuttle in profile, thread spool in teal">
  </picture>
</p>

<h1 align="center">Shuttle</h1>

<p align="center">A browser-based slide deck lab — rich, interactive decks authored on an infinite canvas, each shipped as a single HTML file.</p>

Shuttle provides just enough scaffolding for you and a coding agent to author rich, fully interactive slide decks in pure html and javascript.

Each deck is a fully functioning and customizable react app, authored an organized on an infinite canvas, and bundled as a a single html file that can be easily shared and run in any modern browser.

Included are a handful of pre-built decks that serve as examples and templates both. Simply point your agent of choice at a clone of this project and ask it to spin up a new presentation based on something you like, or build one from scratch.

## Module Map

- [decks](decks/) - where your decks live
- [docs](docs/) - project documentation

## Stack

The stack is intentionally light, but ultimately this is just an npm project - use what you want.

React, TypeScript, and Vite for the shell + a handful of utilities.

## Getting Started

```bash
npm install
npm run dev
```

## Export a deck
```bash
npm run export -- <deck-id>   # writes dist/decks/<deck-id>/, runnable on any static host
npm run export:all            # writes one artifact per shipped deck
```

---

This project's docs and agent workflow are managed with [loom](https://github.com/ZPerrin/loom).
