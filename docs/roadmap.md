---
kind: roadmap
status: living
updated: 2026-07-15
---

## Now

- Taxonomy pass before the product grows further: crystallize what the application is in a small vocabulary (canvas vs. stage, scene vs. slide, workbench metadata vs. authored content, retire or rename "global stage"), then sweep class names, component names, and docs to match. The stage-purity seam is the model: workbench metadata renders on canvas cards only; the stage and the exported artifact render authored `content` and nothing else.
- Produce real slides and ship them: `N` mints an empty scene, an agent authors its content in code, `npm run export <deck>` emits the shareable single-file artifact. Seven checked-in examples now carry the proof from narrative and visual play through interaction and evidence-rich service explanation (deep-time, clockwork, springs, spectra, payload, instrument, service-overview). Binary assets are answered: deck builds inline imported images/audio as data URIs (`assetsInlineLimit`), proven self-contained by the payload and service-overview decks. Still open: video assets (same mechanism, heavier budget).
- Deck-scoped export bundling: the registry's eager `import.meta.glob` (`src/decks/registry.ts`) folds every registered deck, cargo included, into every artifact — `SHUTTLE_DECK` picks what the artifact shows, not what it contains. Evidence: every pre-service-overview export is an identical 1.1M, and deep-time's HTML carries payload's audio data URI; any deck exported today drags service-overview's ~14M of image cargo, so the shareable-file property is already broken, not merely at risk. Fix: deck builds resolve only the `SHUTTLE_DECK` folder (define-driven module resolution or a virtual registry module) so an artifact contains exactly its own deck.


## Ideas
- An Excalidraw authoring surface on the workbench side of the stage-purity seam: embed `@excalidraw/excalidraw` (MIT, React 17–19 peer deps) as a dev-only summon surface for sketching boxes/arrows/labels; persist drawings as committed per-scene JSON sidecars through a sibling of the `deckLayoutDevPlugin` writeback endpoint; the agent reads the drawing JSON as a spec and authors the real scene in code (service-overview is the target register). The editor never ships in any artifact — it is workbench, the drawing is a spec, only the authored scene is content. Same pointer-event fencing the deck contract already prescribes for interactive scenes.
- Zoom-aware content LOD, keyed off raw zoom level if it ever earns its place — today buried stack cards skip React content entirely while every visible scene renders its full live component at all scales.
- A reusable scene/style library decks can opt into: scene factories, layout helpers, and shared visual components (headline treatments, chart frames) that keep the one-line common case without capping expressiveness. The `definitions.map(...)` sugar the shipped decks share is the embryo.
- The global stage leads with the alphabetically-first deck folder; `DEFAULT_DECK_ID` governs only the `?deck=` fallback and export default. Decide whether the default deck should lead the stage (surfaced when demo's name stopped hiding the seam).
- Presenter controls that expose route, camera, progress, and live edit hooks without crowding the canvas. The numbered ribbon and presenter rail were tried and retired; the chain graph is the current answer to route visibility.
- Playwright as an agent-facing validation surface: a real browser the agent drives deterministically — screenshots as shared, quickly interpretable evidence, scripted user gestures (drag a card between two others, reorder, refresh, arrow through the route) as repeatable access patterns. Could displace much of the jsdom/Vitest weight where those tests simulate what a browser would just do, and give operator and agent one fast design language for "show me it works." The in-page probe pattern now in AGENTS.md is the seed; the in-app Browser pane's limits (frozen rAF and CSS animations, dev-only StrictMode behavior) are the motivation.
- Capture export paths — image, PDF, video — if the live artifact earns them.
- Search-driven cross-deck workflows that can clone or reference slides into new compositions without erasing their source-deck identity.
