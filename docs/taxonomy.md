---
kind: reference
status: living
updated: 2026-07-15
---
# Project Taxonomy

Shuttle's shared vocabulary. Use these terms — and only these — in product discussion, code, class names, command labels, tests, and browser evidence. A concept with no term here gets named here first.

## Taxonomy

The **viewport** is the framed window; the **canvas** is the infinite world it looks onto; a **scene** is what the viewport renders at a given time. Exactly two scenes exist: the **canvas scene** (the canvas top-down, decks placed in it) and the **presentation scene** (one slide fullscreen). A **slide** is the object itself — an authored little web page — and it keeps its identity across scenes: a padded card shell in the canvas scene, the real full-viewport page in the presentation scene.

Presentation purity is the load-bearing seam: app metadata (ids, search text, the card shell) exists for the canvas scene and never renders in the presentation scene or the exported artifact.

| term | code | owns |
|---|---|---|
| Canvas | `Canvas` component; `canvas-plane` internal | the infinite world; world coordinates; decks and slides placed in it |
| Viewport | `ViewportState`; `canvas-shell` internal | the framed window onto the canvas: pan, zoom; screen coordinates; live state |
| Viewport Target | `ViewportTarget` | an anonymous aim — a world point plus scale, size-independent; resolved by `viewportForTarget(target, size)` |
| Frame | `ViewportFrame` | a named, routable aim: identity, label, and slide binding wrapped around a target — the entity routes and addresses reference |
| Scene | — | what the viewport renders at a given time; exactly two exist |
| Canvas Scene | `composeCanvasScene`, `CANVAS_SCENE_ID` | the top-down view: every registered deck projected onto one canvas as stacks |
| Presentation Scene | `PresentationScene`, `src/scenes/` | one slide rendered fullscreen; authored content only, no app metadata |
| Presentation | deck (`Deck`, `decks/<id>/`) | a constellation of slides, frames, and a slide route |
| Slide | `SlideDefinition`, `slide.content` | the draggable, routable, authored object: a little web page; card shell in the canvas scene, full page in the presentation scene |
| Slide Route | `Deck.slideRoute`; `routeFrameIds` (frame-id projection) | the ordered path through the deck; arrow keys and export order |
| Route Graph | `RouteGraph` | the slide route drawn slide-to-slide: dashed drifting edges, re-threading live; colloquially "the chain" |
| Sidecar | `deck.meta.json`, `deck.layout.json` | a per-deck JSON beside `index.ts`; meta is authored identity, layout is machine-written local state (gitignored, delete to reset) |
| Slot | `routeSlotsForSlides` | a stable canvas position owned by a route index, not a slide |
| Orphan | — | a framed slide outside the chain: dashed shell, free, spliceable |
| Tether | `chainGeometry` | the break-loose radius: inside reorders or splices, beyond lets go |
| Deck Layout | `DeckLayoutMode` | spatial arrangement: `stack` (slides overlap) or `unstacked` (row) |
| Canvas Address | `CanvasAddress` | URL-addressable orientation: slide/frame, layout, view (`view=presentation` marks the presentation scene), viewport x/y/scale |
| Summon | `SummonSurface` | a temporary UI surface opened by hotkey or command |
| Pilot Action | commands (`CommandId`) | a named action any human, agent, or script performs via visible UI |
| Evidence | — | a screenshot or DOM readout plus state readout after a pilot action |
| Cargo | `assetsInlineLimit`, `decks/payload/assets/` | binary assets (images, audio) a deck imports like modules; deck builds fold them into the artifact as data URIs |

Retired terms: **stage** (was the presentation context; a scene is a way of rendering, not a place); **scene** in its old sense (the draggable card object — that is a slide, in every scene); **workbench** (ideation-era name for the authoring app — it is just the app, `src/app/`); **finder** (the search summon — it is just search, `Search`); **model** (a hedge word — state says state, pure function bags say utils); **global** (the all-decks view is the canvas scene — named for what it shows); **camera** (an aim is a viewport target; a named aim is a frame).

### Naming doctrine

- State says state. The `State` suffix is reserved for snapshot types of live, owned data (`ViewportState`), and state is always owned — by a hook (`useViewportController`) or a component — never loose in a pure module.
- Pure-function modules are named by subject, or `<subject>Utils` for a shared bag (`canvasUtils`).
- Value vs entity: `Target` is anonymous geometry (transient aims — overview fits, deck expansion — exist without frames); `Frame` is identity plus a target (route stops, addresses, labels). A target is size-independent authored intent; `ViewportState` is that intent resolved against one actual screen.
- Implementation names (`canvas-shell`, `canvas-plane`) are private vocabulary of the module realizing a concept (`Canvas`); they never appear in product discussion or cross-module code.

### Pilot actions

| action | key | effect |
|---|---|---|
| Create Slide | `N` | mint an empty slide (UUID id) at the attention point; author content in code after |
| Present Slide | click / `F` | flip into the presentation scene, keeping the canvas-scene return context |
| Route Next | `R` | append the current frame to the slide route |
| Reorder Deck | drag / `[` `]` | seat a slide between two others; slide route, slides, and graph move together |
| Break a Slide Loose | drag past tether | edges snap; the chain closes ranks behind it |
| Splice a Slide In | drop orphan near chain | forming edges preview the splice through the drop point |
| Remove Route Stop | palette | edges cut; the slide reads as an orphan |
| Stack/Unstack Deck | `S` | toggle stack vs. row, preserving active slide and zoom |
| Jump | `J` | orient to a slide, frame, or canvas address |

### Evidence loop

Act through the visible browser → capture screenshot or DOM readout → read the state readout (slide, frame, route position, layout, view, x/y/scale) → report in taxonomy terms.
