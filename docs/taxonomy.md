---
kind: reference
status: living
updated: 2026-07-16
---
# Project Taxonomy

Shuttle's shared vocabulary. Use these terms — and only these — in product discussion, code, class names, command labels, tests, and browser evidence. A concept with no term here gets named here first.

## Taxonomy

Presentation purity is the load-bearing seam: app metadata (ids, search text, the card shell) exists for the canvas scene and never renders in the presentation scene or the exported artifact.

| term | code | owns |
|---|---|---|
| Canvas | `Canvas` component; `canvas-plane` internal | the infinite world; world coordinates; decks and slides placed in it |
| Viewport | `ViewportState`; `canvas-shell` internal | the framed window onto the canvas: pan, zoom; screen coordinates; live state |
| Viewport Target | `ViewportTarget` | an anonymous aim — a world point plus scale, size-independent; resolved by `viewportForTarget(target, size)`; the operator says "camera target" — rename candidate for the next taxonomy sweep |
| Frame | `ViewportFrame` | a named, routable aim: identity, label, and slide binding around a target — the entity routes and addresses reference |
| Scene | — | what the viewport renders at a given time; exactly two exist |
| Canvas Scene | `CanvasScene` (`src/scenes/`), `composeCanvasScene`, `CANVAS_SCENE_ID` | the top-down view: every registered deck projected onto one canvas as stacks; owns the viewport controller, both state atoms, command dispatch, and the chrome overlays |
| Presentation Scene | `PresentationScene`, `src/scenes/` | one slide fullscreen; authored content only |
| Presentation | deck (`Deck`, `decks/<id>/`) | a constellation of slides, frames, and a slide route |
| Slide | `SlideDefinition`, `slide.content` | the draggable, routable, authored object — a little web page; card shell in the canvas scene, full page in the presentation scene |
| Slide Route | `Deck.slideRoute`; `routeFrameIds` (frame-id projection) | the ordered path through the deck; arrow keys and export order |
| Route Graph | `RouteGraph` | the slide route drawn slide-to-slide: dashed drifting edges, re-threading live; colloquially "the chain" |
| Sidecar | `deck.meta.json`, `deck.layout.json` | a per-deck JSON beside `index.ts`; meta is authored identity, layout is machine-written local state (gitignored, delete to reset) |
| Slot | `routeSlotsForSlides` | a stable canvas position owned by a route index, not a slide |
| Orphan | — | a framed slide outside the chain: dashed shell, free, spliceable |
| Tether | `chainGeometry` | the break-loose radius: inside reorders or splices, beyond lets go |
| Deck Layout | `DeckLayoutMode` | spatial arrangement: `stack` (slides overlap) or `unstacked` (row) |
| Layout Commit | `commitLayout` | the one write path for the layout trio: slides move, per-slide targets and frame targets recompute in the same commit |
| Subject | `CanvasSubject`, `patchSubject` | what has focus on the canvas and in what mode: slide, source deck, frame, route index, presented slide, hovered deck — patched atomically, never by setter barrage |
| Canvas Address | `CanvasAddress` (parsed), `CanvasSceneAddress` (the scene's outward report) | URL-addressable orientation: slide/frame, layout, view (`view=presentation` marks the presentation scene), viewport x/y/scale; App owns the URL round-trip — parsed at boot only, so browser checks renavigate rather than pushState |
| Chrome | `AppChrome`; `chrome.toggle` (`\`) | the persistent control surface around the canvas — state readout and controls; hidden chrome is the working Zen posture; a design pass is roadmapped |
| Palette | `CommandPalette`, `SearchPalette`; `PaletteKind` | a transient surface summoned by hotkey or command, dismissed by Esc; one palette open at a time — command and search flavors ("summon" survives as the verb) |
| Pilot Action | commands (`CommandId`) | a named action any human, agent, or script performs via visible UI |
| Evidence | — | a screenshot or DOM readout plus state readout after a pilot action |
| Cargo | `assetsInlineLimit`, `decks/*/assets/` | binary assets (images, audio, video) a deck imports like modules; deck builds fold them into the artifact as data URIs at 4/3 weight; compressed on the bench before commit (doctrine in decks/README); the wire is `http:` in dev, `data:` in the artifact — code treats the URL as opaque |

### Pilot actions

| action | key | effect |
|---|---|---|
| Create Slide | `N` | mint an empty slide (UUID id) at the attention point; author content in code after |
| Present Slide | click / `F` | flip into the presentation scene, keeping the canvas-scene return context |
| Route Next | `R` | append the current frame to the slide route |
| Reorder Deck | drag / `[` `]` | seat a slide between two others; slide route, slides, and graph move together |
| Break a Slide Loose | drag past tether | edges snap; the chain closes ranks behind it |
| Splice a Slide In | drop orphan near chain | forming edges preview the splice through the drop point |
| Remove Route Stop | command palette | edges cut; the slide reads as an orphan |
| Stack/Unstack Deck | `S` | toggle stack vs. row, preserving active slide and zoom |
| Jump | address in URL | orient to a slide, frame, or canvas address; addresses parse at boot only — renavigate (the J palette was retired as redundant: search covers slides, the URL covers everything) |

### Evidence loop

Act through the visible browser → capture screenshot or DOM readout → read the state readout (slide, frame, route position, layout, view, x/y/scale) → report in taxonomy terms.
