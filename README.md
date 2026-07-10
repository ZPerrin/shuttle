---
kind: readme
status: living
updated: 2026-07-10
---
# Shuttle

Shuttle is a browser-native presentation lab for building expressive, agent-shaped presentation software. The first artifact is a self-demo: a live canvas that proves the workflow by using itself as the shared design surface.

## Overview

Shuttle treats the browser as the presentation runtime and the collaboration surface. Instead of forcing ideas into slide-deck or desktop-app constraints, it uses a slim web app, design tokens, native motion, and focused scripts/skills so agents can quickly produce the exact presentation experience a user is trying to make.

The durable investment is not a giant framework. It is the harness around the work: a repeatable way to run the preview, inspect the result, promote proven patterns into deterministic helpers, and keep the artifact easy to reshape.

## Project Vision

The living product charter is [docs/charter.md](docs/charter.md). It captures Shuttle's current north star: a tactile infinite-canvas map for authoring and a responsive fullscreen HTML stage for presenting.

## Module Map

- [decks](decks/) - shareable deck folders; each `decks/<id>/` holds a `deck.meta.json` sidecar and an `index.ts` of scenes, camera targets, and route
- [docs](docs/) - roadmap, project decisions, and durable working notes

## Chosen Stack

Shuttle starts with React, TypeScript, and Vite for the app shell and authoring ergonomics.

The presentation layer is platform-first:

- Design tokens are the source of truth for color, type, spacing, shape, and elevation.
- Native CSS owns layout, responsive behavior, and simple transitions.
- Web Animations API and View Transition API handle browser-native motion when runtime control or scene transitions need it.
- React animation helpers are opt-in tools for layout and gesture ergonomics once a scene earns them.
- GSAP and Three.js are opt-in power tools for scenes that earn heavier choreography or 3D.

## Getting Started

Install dependencies and run the local preview:

```bash
npm install
npm run dev
```

The app opens on the global stage with every registered deck collapsed. Use pointer drag to pan, wheel or trackpad scroll to zoom, `0` to reset, arrow keys to move along the active route, `F` to toggle the presentation stage, `S` to expand or collapse the contextual deck, `O` to search slides, `J` to jump by address, `\` to toggle chrome, and `C` or `Cmd/Ctrl+K` to open the command palette.

Decks live under [decks](decks/), one folder per deck; drop in a new `decks/<id>/` (with a `deck.meta.json` and `index.ts`) and it is discovered automatically. Address a deck with the `?deck=<id>` URL param. Produce a self-contained, shareable bundle with:

```bash
npm run export -- <deck-id>   # writes dist/decks/<deck-id>/, runnable on any static host
```
