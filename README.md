---
kind: readme
status: living
updated: 2026-07-15
---
# Shuttle

Shuttle is a browser-native presentation lab: a tactile infinite-canvas map for authoring and a responsive fullscreen presentation scene for presenting, shaped so humans and agents can inspect, revise, and prove the artifact in the live browser.

## Module Map

- [decks](decks/) - the shipped decks and the deck contract; see [decks/README.md](decks/README.md) for the authoring conventions (slide shape, CSS scoping, gestures, reduced motion, cargo)
- [docs](docs/) - project documentation and design artifacts

## Stack

React, TypeScript, and Vite for the shell. The presentation layer is platform-first: design tokens, native CSS, and the Web Animations / View Transition APIs own layout and motion. Runtime dependencies are react, react-dom, and motion (adopted by the springs and deep-time decks); heavier libraries (GSAP, Three.js) stay opt-in for slides that earn them.

## Getting Started

```bash
npm install
npm run dev
```

The app opens on the canvas scene with every registered deck collapsed. Drag to pan, scroll to zoom; `C` or `Cmd/Ctrl+K` opens the command palette, which indexes every shortcut.

Drop a new `decks/<id>/` folder (a `deck.meta.json` plus `index.ts`) and it is discovered automatically; address a deck with the `?deck=<id>` URL param. Produce a self-contained, shareable bundle with:

```bash
npm run export -- <deck-id>   # writes dist/decks/<deck-id>/, runnable on any static host
npm run export:all            # writes one artifact per shipped deck
```
