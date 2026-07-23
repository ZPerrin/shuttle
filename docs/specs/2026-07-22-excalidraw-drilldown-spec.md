---
kind: spec
status: living
updated: 2026-07-22
---

# Excalidraw drill-down template — draw the 20k view, click into the deck

Excalidraw becomes a shuttle authoring surface, and its drawings become a new
kind of slide (O2, M1 — reframed). The operator draws a large diagram with
(near-)full open-source Excalidraw, binds drawn elements to runs of the deck's
own slides, and the shipped artifact carries only the rendered diagram plus a
thin HTML/JS interaction layer: click a drawn box → full-page modal carousel
paging through the bound slides → Escape back to the 20k view. The pattern the
hand-coded service-overview deck emulates (diagram → hotspot → story overlay)
becomes drawable.

This reframes O2's original "drawing-as-spec" posture: the drawing is no
longer an input the agent translates to code — the drawing *is* the overview
slide. Detail slides remain real coded slides; the binding is a thin
`elementId → slideIds` mapping, so there is exactly one content model.

## What ships, what doesn't

- **App side (dev-only):** a summoned Excalidraw authoring surface. Draw,
  bind, save. Lazy-loaded and excluded from every artifact build — same
  presentation-purity seam as the rest of the dev machinery.
- **Artifact side:** a committed self-describing SVG rendered by a reusable
  `DiagramSlide` component, plus a modal slide-carousel. Zero Excalidraw code
  in any artifact; the interaction layer is a delegated click handler and CSS
  on the SVG's own element groups.
- **Demo:** one new deck proves the template, in service-overview's register
  (20k architecture → drill-downs). The existing service-overview deck stays
  untouched as the hand-coded reference until the drawn version ships.

## Data model — sidecars in `decks/<id>/`

Following the `deck.layout.json` precedent, two committed files:

- **`deck.drawing.json`** — `{ version: 1, scene, bindings }`. `scene` is the
  Excalidraw scene JSON (editable source of truth); `bindings` maps
  `elementId → { slideIds: string[] }`, targeting the deck's own slides.
- **`deck.drawing.svg`** — the baked artifact: `exportToSvg` output
  post-processed so every element `<g>` carries `data-element-id` and bound
  groups carry `data-bound-slides`. Committed so artifact builds never touch
  Excalidraw; regenerated on every save.

A new `deckDrawingDevPlugin` (sibling of `deckLayoutDevPlugin`) exposes
`/__shuttle/deck-drawing`: POST validates (deck-id pattern, shape check,
JSON-only content type for the CORS-preflight guard, never scaffolds, never
writes outside `decks/<id>/`) and writes both files.

## Authoring surface (dev-only)

A full-screen surface hosting `<Excalidraw>`, opened for a specific deck
(addressable, e.g. `?draw=<deckId>`). It loads `deck.drawing.json` and adds
one shuttle-side affordance: when a selection is active, a **binding panel**
appears listing the deck's slides from the registry — bind/unbind the
selection to a slide run. Save bakes the SVG in-browser via Excalidraw's
export util and POSTs scene + bindings + SVG to the endpoint.

Right-click stays Excalidraw's own context menu — the OSS package does not
expose context-menu extension — so selection-panel is the binding gesture.

## Runtime — `DiagramSlide` + modal carousel

- **`DiagramSlide`** (reusable, the M1 slide-library embryo): renders the
  committed SVG inline; styles `[data-bound-slides]` with cursor, hover, and a
  standing affordance so drill-downs are discoverable; delegates clicks.
  Because the interactive regions are the drawn SVG shapes themselves, hotspot
  and artwork cannot diverge — there is no overlay to drift.
  **Pan/zoom is v1:** the wheel/pointer pan-zoom `ArchitectureSlide` already
  proves (with its local-interaction fencing) lifts into `DiagramSlide`, so
  one large diagram works on the shipped artifact; SVG keeps it crisp at any
  zoom.
- **Modal carousel:** clicking a bound element opens a full-page overlay
  paging through the bound slides — real slide content rendered with the same
  slide machinery, arrow keys/buttons to page, Escape back to the diagram. A
  lean sibling of `PresentationScene` (it pages a bound run, not the deck
  route), placed so both the app canvas and exported artifacts can use it.

## Sequencing & risk

1. **Spike first:** install `@excalidraw/excalidraw`, export a three-box
   scene, verify the group↔element correspondence the stamping pass relies
   on. This is the load-bearing unknown. The bake runs dev-side and its
   output is committed, so an upstream format change breaks visibly at
   re-export time, never in a shipped artifact. Fallback if the spike
   surprises: a same-viewBox SVG overlay whose hit regions are rebuilt from
   element geometry (same coordinate space, so still drift-proof) — no other
   design change.
2. Sidecar plugin → authoring surface → `DiagramSlide` + modal → demo deck.
3. **Bundle watch:** Excalidraw is heavy; lazy-load it dev-only, and pin the
   "never ships" invariant with a size/content assertion on the demo
   artifact export.

## Testing

- Unit tests for the stamping pass and plugin validation (pattern:
  `deckLayoutDevPlugin.test.ts`).
- A contract test that the demo artifact contains zero Excalidraw modules.
- Browser evidence via dispatched `PointerEvent` sequences: click bound
  element → modal opens on the right slide → page → Escape returns.

## Deferred to plan time

- Theme handling (dark/light SVG export vs. one theme-neutral palette).
- Affordance styling — operator-eyes territory.
- Bindings as explicit slide-id lists vs. ranges.
- Whether the drawn deck eventually replaces service-overview.
