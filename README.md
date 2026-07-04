---
kind: readme
status: living
updated: 2026-07-03
---
# Shuttle

Shuttle is a browser-native presentation lab for building expressive, agent-shaped presentation software. The first artifact is a self-demo: a live canvas that proves the workflow by using itself as the shared design surface.

## Overview

Shuttle treats the browser as the presentation runtime and the collaboration surface. Instead of forcing ideas into slide-deck or desktop-app constraints, it uses a slim web app, design tokens, native motion, and focused scripts/skills so agents can quickly produce the exact presentation experience a user is trying to make.

The durable investment is not a giant framework. It is the harness around the work: a repeatable way to run the preview, inspect the result, promote proven patterns into deterministic helpers, and keep the artifact easy to reshape.

## Module Map

- [docs](docs/) - roadmap, project decisions, and durable working notes

## Chosen Stack

Shuttle starts with React, TypeScript, and Vite for the app shell and authoring ergonomics.

The presentation layer is platform-first:

- Design tokens are the source of truth for color, type, spacing, shape, elevation, and motion.
- Native CSS owns layout, responsive behavior, and simple transitions.
- Web Animations API and View Transition API handle browser-native motion when runtime control or scene transitions need it.
- Motion is the default React animation helper for layout and gesture ergonomics.
- GSAP and Three.js are opt-in power tools for scenes that earn heavier choreography or 3D.

## Getting Started

The initial repository is the project spine. The first implementation pass should add the live Vite app, start the local dev server, and make the preview pane the shared canvas for all design iteration.
