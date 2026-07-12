---
kind: roadmap
status: living
updated: 2026-07-12
---

## Now

- File System Access API write-back so the UI can persist deck structure into a UI-owned `decks/<id>/deck.layout.json` sidecar. Design approved in [specs/2026-07-11-deck-write-back-design.md](specs/2026-07-11-deck-write-back-design.md); this is the write-back slice the chain graph deferred.
  - Survey: the codebase has zero persistence — route edits live in `App` `useState` and only the view address survives reload via URL params. A deck is executable TS whose scenes embed live React elements, discovered by an eager Vite glob, so the sidecar (not TS patching) carries UI edits; demo even computes scene positions (`index * STRIDE`), leaving no literals to patch.
- Deck exports are single-file and presentation-only as of the deck-export
  slice: `npm run export <deck>` emits one `dist/decks/<deck>/index.html`
  that opens from `file://` and boots the fullscreen stage flow at the first
  route stop (`--inline` is gone — single-file is the only flavor). Open
  question deferred: video assets in artifacts.
- Zoom-aware rendering beyond collapsed-deck elision.
  - Survey: the scale-band system (`world`/`map`/`focus`/`detail`) is gone — it only gated dragging (a gate that caused more bugs than it prevented) and faded the route graph at detail zoom. The app now has two modes: the canvas (drag works at every zoom) and the fullscreen stage. Content LOD, if it comes, keys off raw zoom level; today buried stack cards skip React content entirely while every visible scene renders its full live component at all scales.

## Ideas

- Taxonomy pass before the product grows further: crystallize what the application is in a small vocabulary (canvas vs. stage, scene vs. slide, workbench metadata vs. authored content, retire or rename "global stage"), then sweep class names, component names, and docs to match. The stage-purity seam is the model: `title`/`eyebrow`/`body`/`searchText` are workbench metadata that renders on canvas cards only; the stage and the exported artifact render authored `content` and nothing else.
- A reusable scene/style library decks can opt into: scene factories, layout helpers, and shared visual components (headline treatments, chart frames) that keep the one-line common case without capping expressiveness. The demo deck's `definitions.map(...)` sugar is the embryo.
- Presenter controls that expose route, camera, progress, and live edit hooks without crowding the canvas. The numbered ribbon and presenter rail were tried and retired; the chain graph is the current answer to route visibility.
- Playwright as an agent-facing validation surface: a real browser the agent drives deterministically — screenshots as shared, quickly interpretable evidence, scripted user gestures (drag a card between two others, reorder, refresh, arrow through the route) as repeatable access patterns. Could displace much of the jsdom/Vitest weight where those tests simulate what a browser would just do, and give operator and agent one fast design language for "show me it works." The atomic browser-evidence helper experiment in `.loom/warp.md` is the seed; the in-app Browser pane's limits (frozen rAF, screenshot timeouts over live canvases) are the motivation.
- Capture export paths — image, PDF, video — if the live artifact earns them.
- Search-driven cross-deck workflows that can clone or reference slides into new compositions without erasing their source-deck identity.
