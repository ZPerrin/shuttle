---
kind: readme
status: living
updated: 2026-07-25
---
<p align="center">
  <img src="webapp/public/favicon.svg" width="160" alt="Shuttle - a boat shuttle in profile, thread spool in teal">
</p>

<h1 align="center">Shuttle</h1>

<p align="center"><em>A browser-based presentation lab: rich interactive decks authored on an infinite canvas and shipped as a single HTML file.</em></p>

Shuttle gives a human and a coding agent one browser-native surface for building
live slide decks. Each deck is a small React app: authored on the canvas,
presented fullscreen, and exportable as a static artifact that runs in a modern
browser.

## Live Demo

Open the [live Drawn Overview](https://zperrin.github.io/shuttle/). It maps the
shipped demo decks and runs as one self-contained Shuttle export.

## Module Map

- [decks](decks/) - deck source, sidecars, and demo map.
- [docs](docs/) - project charter, roadmap, taxonomy, and live review queues.
- [webapp](webapp/) - the Vite/React app and build scripts.

## Getting Started

```bash
cd webapp
npm install
npm run dev
```

```bash
npm run gate
```

`npm run gate` runs TypeScript, Biome, and Vitest. A code change is not done
until it passes.

## Export A Deck

```bash
cd webapp
npm run export -- <deck-id>
npm run export:all
```

Exports are written to `dist/decks/<deck-id>/` at the repo root and can be served
by any static host. Decks with binary cargo transcode media during export, so
those builds need `ffmpeg` and `cwebp` on `PATH`.

```bash
# macOS
brew install ffmpeg webp

# Windows
winget install Gyan.FFmpeg
```

For `cwebp` on Windows, install Google's libwebp package and add its `bin\`
folder to `PATH`.

## Peer Dependency Note

The in-app drawing authoring surface vendors Excalidraw, whose bundled Radix
peer dependency pins React `<=18` while Shuttle uses React 19. This works under
npm's default peer resolution, but strict-peer installs can fail.

---

This project's docs and agent workflow are managed with [loom](https://github.com/ZPerrin/loom).