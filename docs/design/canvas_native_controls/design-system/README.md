---
kind: design
status: living
updated: 2026-07-03
---
# Shuttle Design System - Canvas Native Controls

This is the contract for Shuttle's first design-system page. The page and token file are a working artifact for defining the visual language before production implementation.

The system is canvas-native: mono-forward, hairline-ruled, motion-aware, and quiet until summoned.

## Files

| file | purpose |
|---|---|
| [tokens.css](tokens.css) | Canonical CSS custom properties for light and dark themes |
| [index.html](index.html) | Living design-system sheet that consumes the tokens |

## Token Principles

Use `tokens.css` as the visual source of truth. The HTML page is documentation that consumes those tokens.

- Prefer semantic tokens over one-off values.
- Use `oklch()` for new colors.
- Keep chroma restrained.
- Use hairlines, spacing, and type contrast before heavy fills.
- Keep active state color changes precise and local.
- Preserve tabular numbers in readouts.

## Surface Inventory

### Canvas Field

The base spatial surface. It uses a quiet grid to communicate location and zoom without becoming decorative.

Suggested app target: `src/canvas/CanvasPlane.tsx`.

### Scene

A rendered canvas object. Scene anatomy:

- Eyebrow or scene code.
- Title.
- Body or prompt.
- Content region.
- Optional frame marker.

Suggested app targets: `src/scenes/` and `src/renderers/SceneRenderer.tsx`.

### Frame Readout

Compact orientation evidence. It reports the active presentation, scene, frame, route position, x, y, scale, and motion.

Suggested app target: `src/app/WorkbenchChrome.tsx`.

### Summoned Control

A temporary surface opened by hotkey, pointer gesture, or command. Initial summons:

- `Create Scene`
- `Frame This`
- `Route Next`
- `Set Motion`
- `Jump`

Summoned controls should be real forms or buttons with accessible names and stable hooks.

### Scale Bands

Scale bands decide which affordances appear:

- `World`
- `Map`
- `Focus`
- `Detail`

The first buildable slice only needs `Map` and `Focus`.

### Motion Presets

- `Snap`: 120ms, quick scene-to-scene movement.
- `Glide`: 360ms, normal route movement.
- `Drift`: 900ms, spatial orientation or tours.

Reduced-motion mode preserves final camera state while simplifying travel.

## Hotkey Vocabulary

| key | action |
|---|---|
| `N` | summon `Create Scene` |
| `F` | `Frame This` |
| `R` | `Route Next` |
| `M` | `Set Motion` |
| `J` | `Jump` |
| `0` | reset or map view |
| `Left` / `Right` | previous or next frame |
| `Cmd/Ctrl+K` | command palette |
| `Esc` | dismiss the top summoned surface |

Hotkeys must be scoped to the Shuttle root and must not fire while typing in a field.

## Domain Terms

Use the canvas-language terms when naming components and tests:

| design term | code-facing term | meaning |
|---|---|---|
| Canvas | `CanvasPlane` | Shared spatial surface |
| Scene | `SceneDefinition` | Rendered object on the canvas |
| Frame | `CameraFrame` | Saved camera view |
| Route | `FrameRoute` | Ordered sequence of frames |
| Summon | `SummonSurface` | Temporary command UI |
| Canvas Address | `CanvasAddress` | URL-orientable visual state |
| Evidence | `BrowserEvidence` | Screenshot plus state readout |

## Browser Evidence

Every visual iteration should produce:

1. A visible browser action.
2. A screenshot.
3. A compact state readout.
4. A note in canvas-language terms describing what changed.

## Implementation Notes

Do not copy this static HTML into production. Use it as a visual contract for the next implementation plan. Production should reuse existing React, TypeScript, Vite, token, motion, and renderer patterns already present in Shuttle.
