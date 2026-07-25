---
kind: readme
status: living
updated: 2026-07-24
---
<p align="center">
  <img src="webapp/public/favicon.svg" width="160" alt="Shuttle — a boat shuttle in profile, thread spool in teal">
</p>

<h1 align="center">Shuttle</h1>

_<p align="center">A browser-based presentation lab — rich, interactive decks authored on an infinite canvas, 
shipped as a single HTML file.</p>_  
  
  


Shuttle provides just enough scaffolding for you and a coding agent to author rich, fully interactive slide decks in pure html and javascript.

Each deck is a fully functioning and customizable react app, authored and organized on an infinite canvas, and bundled as a single html file that can be easily shared and run in any modern browser.

Included are a handful of pre-built decks that serve as examples and templates both. Simply point your agent of choice at a clone of this project and ask it to spin up a new presentation based on something you like, or build one from scratch.

## Live demo

Open the [live Drawn Overview](https://zperrin.github.io/shuttle/), one self-contained Shuttle artifact that maps five representative capabilities to complete example decks. There is nothing to download or install.

## Module Map

- [decks](decks/) - where your decks live
- [docs](docs/) - project documentation
- [webapp](webapp/) - the app itself (self-contained npm project)

## Stack

The stack is intentionally light, but ultimately this is just an npm project - use what you want.

React, TypeScript, and Vite for the shell + a handful of utilities.

## Getting Started

```bash
cd webapp
npm install
npm run dev
```

```bash
npm run gate   # tsc + biome + vitest — a change isn't done until this passes
```

## Export a deck
```bash
# from webapp/
npm run export -- <deck-id>   # writes dist/decks/<deck-id>/ at the repo root, runnable on any static host
npm run export:all            # writes one artifact per shipped deck
```

Decks with binary cargo transcode it at export (WebP / AAC / H.264), so those builds need `ffmpeg` (audio + video) and `cwebp` (images) on your PATH. Decks without a `deck.export.json` sidecar skip this and export with no tools.

```bash
# macOS
brew install ffmpeg webp

# Windows — ffmpeg via winget; cwebp ships in Google's libwebp (no winget pkg),
# so download libwebp, unzip, and add its bin\ to PATH
winget install Gyan.FFmpeg
```

## A note on peer dependencies

The in-app drawing authoring surface vendors Excalidraw, whose bundled Radix
peer dependency pins React `<=18` against this project's React 19. This works
fine under npm's default (non-strict) peer resolution — which is what `npm
install` here uses — but will fail if you switch to a strict-peer setup
(`npm install --strict-peer-deps`, pnpm's default, etc.).

---

This project's docs and agent workflow are managed with [loom](https://github.com/ZPerrin/loom).
