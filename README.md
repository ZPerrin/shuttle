---
kind: readme
status: living
updated: 2026-07-12
---
# Shuttle

Shuttle is a browser-native presentation lab: a tactile infinite-canvas map for authoring and a responsive fullscreen HTML stage for presenting, shaped so humans and agents can inspect, revise, and prove the artifact in the live browser.

## Module Map

- [decks](decks/) - shareable deck folders; each `decks/<id>/` holds a `deck.meta.json` sidecar and an `index.ts` of scenes, camera targets, and route; UI reorders persist to a gitignored `decks/<id>/deck.layout.json` written back through the dev server
- [docs](docs/) - project documentation and design artifacts

## Stack

React, TypeScript, and Vite for the shell. The presentation layer is platform-first: design tokens, native CSS, and the Web Animations / View Transition APIs own layout and motion. React and react-dom are the only runtime dependencies today; animation libraries (Motion, GSAP, Three.js) are opt-in for scenes that earn them.

## Getting Started

```bash
npm install
npm run dev
```

The app opens on the global stage with every registered deck collapsed. Drag to pan, scroll to zoom; `C` or `Cmd/Ctrl+K` opens the command palette, which indexes every shortcut.

Drop a new `decks/<id>/` folder (a `deck.meta.json` plus `index.ts`) and it is discovered automatically; address a deck with the `?deck=<id>` URL param. Produce a self-contained, shareable bundle with:

```bash
npm run export -- <deck-id>   # writes dist/decks/<deck-id>/, runnable on any static host
```
