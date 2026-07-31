---
kind: readme
status: living
updated: 2026-07-31
---
# Habit Light

A bench for one unresolved decision in **Jack**: how the habit panel's day-light
should look. The panel is a grid of lights, one per day; lit means the habit was
kept that day, and a click toggles the day. Two rounds of mockups were rejected,
both for the same two reasons — they were judged naked on a blank card, and they
imported a glossy vocabulary (radial gradients, blooms, bezels) that Jack does
not use anywhere.

This deck exists so the third round is judged properly.

## The three slides

| slide | id | what it settles |
| --- | --- | --- |
| Treatments | `habit-light-treatments` | head-to-head, two treatments at once, either theme, at the day / week / month cell sizes stacked as a scale ladder |
| Year Wall | `habit-light-year-wall` | 365 lights in the real 53×7 weekday grid at the real 13px cell, inside mock app chrome, light theme stacked over dark |
| Unlit Diagnosis | `habit-light-unlit-diagnosis` | why light theme reads wrong and dark theme reads right, as numbers rather than as an opinion |

Address any of them directly:

```
?view=presentation&slide=habit-light-year-wall
```

The panel is authored at Jack's real pixel sizes — a 13px cell, a 793px year
wall — so judge it **at 1:1**: open it on the canvas at 100% zoom rather than
fullscreen, where the presentation scene scales the whole 960×540 surface to the
viewport and takes the cell size with it.

## The treatments

- **Baseline** — the shipped `habit.css`, copied rule for rule. The control.
- **Blueprint-native** — no shading at all: unlit is the paper with a ruled
  hairline, lit is a solid fill with a rim one step darker, chunk from size and
  corner radius.
- **Socket** — unlit is a recess cut into the paper (zero fill delta, shaded
  walls, a ruled mouth), lit sits down in the well with no outer glow.
- **Keycap** — a flat key face over a hard zero-blur skirt; a press travels the
  full skirt depth and the wall collapses.

Every colour is a Jack token, lifted verbatim into `slides/habitTokens.css` and
scoped to `.hl-theme` so two themes can stand side by side. There is not one
gradient in the deck, and a test enforces that.

## Working on it

- Treatments live in `slides/habitTreatments.css`, one commented block each.
  Adding a fifth means adding a block there and a key to `TREATMENT_KEYS` in
  `slides/HabitPanel.tsx`; everything else — both bench panes, the year wall,
  the diagnosis table — picks it up.
- Geometry and the lit/unlit runs are pure and tested (`slides/habitPattern.ts`).
  The walls come from a fixed-seed Markov walk, never `Math.random` and never the
  clock, so a slide is the same artifact on every mount and two treatments are
  always compared on the same wall.
- A whole-slide root fills its own layout box (`position: relative; width:
  100%; height: 100%`). `.slide-content` is not a positioned ancestor, so an
  `inset: 0` slide root escapes to the canvas plane and paints over its
  neighbouring cards.
