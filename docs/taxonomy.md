---
kind: reference
status: living
updated: 2026-07-12
---
# Project Taxonomy

Shuttle's shared vocabulary. Use these terms — and only these — in product discussion, code, class names, command labels, tests, and browser evidence. A concept with no term here gets named here first.

## Taxonomy

Two contexts anchor everything: the `Canvas` is the authoring space; the `Stage` is the shipped page. Workbench metadata (ids, search text, the card shell) exists for the canvas and never renders on the stage.

| term | code | owns |
|---|---|---|
| Canvas | `CanvasPlane` | the shared spatial world; pan, zoom, drag at every scale |
| Presentation | deck (`Deck`, `decks/<id>/`) | a constellation of scenes, frames, and a route |
| Scene | `SceneDefinition` | a canvas object: padded card shell around authored content; UUID id, content is its label |
| Authored Content | `scene.content` | the slide itself — the only thing the stage and export render |
| Stage | `PresentationStage` | fullscreen render of authored content; no workbench metadata |
| Frame | `CameraFrame` | a saved camera view of a scene or region |
| Route | `routeFrameIds` | the ordered path through frames; arrow keys and export order |
| Route Graph | `RouteGraph` | the route drawn card-to-card: dashed drifting edges, re-threading live; colloquially "the chain" |
| Sidecar | `deck.meta.json`, `deck.layout.json` | a per-deck JSON beside `index.ts`; meta is authored identity, layout is machine-written local state (gitignored, delete to reset) |
| Slot | `routeSlotsForScenes` | a stable canvas position owned by a route index, not a scene |
| Orphan | — | a framed scene outside the chain: dashed shell, free, spliceable |
| Tether | `chainGeometry` | the break-loose radius: inside reorders or splices, beyond lets go |
| Deck Layout | `DeckLayoutMode` | spatial arrangement: `stack` (cards overlap) or `unstacked` (row) |
| Canvas Address | `CanvasAddress` | URL-addressable orientation: scene/frame, layout, view, camera |
| Summon | `SummonSurface` | a temporary UI surface opened by hotkey or command |
| Pilot Action | commands (`CommandId`) | a named action any human, agent, or script performs via visible UI |
| Evidence | — | a screenshot or DOM readout plus state readout after a pilot action |
| Cargo | `assetsInlineLimit`, `decks/payload/assets/` | binary assets (images, audio) a deck imports like modules; deck builds fold them into the artifact as data URIs |

### Pilot actions

| action | key | effect |
|---|---|---|
| Create Scene | `N` | mint an empty scene (UUID id) at the attention point; author content in code after |
| Stage Scene | click / `F` | open on the stage, keeping the canvas return context |
| Route Next | `R` | append the current frame to the route |
| Reorder Deck | drag / `[` `]` | seat a card between two others; route, cards, and graph move together |
| Break a Card Loose | drag past tether | edges snap; the chain closes ranks behind it |
| Splice a Card In | drop orphan near chain | forming edges preview the splice through the drop point |
| Remove Route Stop | palette | edges cut; the card reads as an orphan |
| Stack/Unstack Deck | `S` | toggle card-stack vs. row, preserving active scene and zoom |
| Jump | `J` | orient to a scene, frame, or canvas address |

### Evidence loop

Act through the visible browser → capture screenshot or DOM readout → read the state readout (scene, frame, route position, layout, view, x/y/scale) → report in taxonomy terms.
