---
kind: spec
status: living
updated: 2026-07-21
---

# URL address contract — the agent's deterministic control substrate

_O11 (M1). The canvas address becomes a supported, documented way to land anywhere in the app: any slide, frame, or scene reachable by one deep link that centers, mounts, and settles deterministically. Paired with a dev-only probe, the loop closes in both directions: navigate by link, verify by readout._

## Why

The drag session's agent burned most of its browser time on navigation because addresses aren't a contract today: `?slide=` in a copied URL is inert for centering (coordinates win and return early), the `x`/`y` translation semantics are underivable from outside the app, a slide buried in its deck's stack never mounts its content, and `view=presentation` is recommended in AGENTS.md but unverified. Each session also rebuilds a throwaway in-page probe. This spec makes the address the standing review instrument and ships the probe once.

## The contract

Addresses parse **at boot only**; renavigation is the control model (existing taxonomy tenet, kept deliberately — every deep link is a fresh, reproducible state).

### Precedence: semantic wins

When `slide=` or `frame=` is present, `x`/`y` are **ignored**. `scale=` remains honored as an optional zoom override on the semantic focus. Coordinate-only URLs (the operator's copied resume-state) behave exactly as today: raw viewport restore. Copied URLs carry both forms; edited or hand-authored links with `slide=`/`frame=` now do what they say.

### Supported forms

| Address | Behavior |
|---|---|
| `?slide=X` | Centers X at fit scale, immediately (no animation). Promotes X to its deck's **stack lead** so its content mounts. Deck stays stacked — a deep link orients, it does not rearrange. |
| `?slide=X&scale=S` | Same, at zoom S instead of fit. |
| `?frame=F` | `focusFrameById`, immediate; frame implies its slide, same lead-promotion and scale rules. |
| `?slide=X&layout=unstacked` | Explicit opt-in to full-deck context: X's deck unstacks, X leads. `layout=stack\|free` likewise honored as today. |
| `?view=presentation&slide=X` | Boots directly into the presentation scene on X. Verified live as part of this work; fixed if broken. |
| `?x=&y=&scale=` (no slide/frame) | Raw viewport restore — operator resume-state, unchanged. Not for agent authoring; the translation semantics are internal. |
| unknown/stale id | Falls through to the default boot view. Never a crash — a dead link degrades to "you're at the canvas." |

### Writer changes

- Drop the write-only `deck=` param (`slide` implies deck; the parser never read it).
- Writer output stays canonical: semantic params first, coordinates last, so a copied URL is also a valid semantic link once coordinates are stripped.

## Implementation shape

- **`resolveAddressIntent(address, context) → intent`** — extract the boot-apply block (currently `CanvasScene.tsx` ~1740) into a pure function in `src/app/`, returning a declarative intent (subject patch, layout action, lead promotion, viewport action). CanvasScene executes the intent. Precedence becomes unit-testable and the 1800-line scene shrinks.
- **Stack-lead promotion reuses the existing idiom.** `focusSlideById` already calls `restackAroundSlide` (→ `layoutSlidesForDeckMode` with a `leadSlideId`) when the target is stacked — the addressed slide becomes the pile's lead and mounts. No new mechanism; the fix is making the semantic path actually run (precedence) and covering it with tests.
- **Presentation-scene path**: verify `restoreAddressViewMode` end-to-end in the browser; repair whatever breaks the `view=presentation&slide=X` boot.

## The probe (dev-only)

`window.__shuttle`, installed only under `import.meta.env.DEV`. Never present in artifact builds — the presentation-purity seam applies; the installer lives on the app side.

| Call | Returns |
|---|---|
| `.census()` | One JSON readout: scene (canvas/presentation), active slide/frame/deck, layout mode, mounted slide ids, viewport. |
| `.address()` | The current canonical address string (what the writer would emit). |
| `.addressFor(id)` | A semantic deep link (`?slide=X` / `?frame=F` form) for any slide or frame id — agents ask, they don't derive. Unknown id → `null`. |

This promotes AGENTS.md's "install one reusable in-page probe per session" discipline into the app, once.

## Testing & verification

- **Unit**: parser round-trip (incl. dropped `deck=`); `resolveAddressIntent` precedence cases — slide-only, slide+coords (coords ignored), frame, `scale` override, `layout` combinations, buried-in-stack promotion, presentation view, unknown ids.
- **Live browser matrix** (the review lens itself): each supported form above, booted fresh — asserts it centers (viewport math vs `getBoundingClientRect`), mounts (addressed slide's content in DOM), and settles (no pending transition). Probe calls verified against the same states.

## Docs

- **AGENTS.md**: a standing "getting anywhere by address" section — the supported-forms table plus the probe, replacing the scattered per-session advice.
- **taxonomy.md**: Canvas Address entry updated (semantic precedence, lead promotion, probe pointer).

## Out of scope

- URL as a command surface (arrangement, surfaces, theme, bench tuning — O9b rides these rails later).
- In-session address application (pushState navigation) — boot-only parsing is a kept tenet.
- Layout persistence interactions (O4).
