---
kind: readme
status: living
updated: 2026-08-28
---
# Jack Prototypes

A Jack prototype bench for one unresolved decision: how the habit panel's day-light
should look. The panel is a grid of lights, one per day; lit means the habit was
kept that day, and a click toggles the day. Two rounds of mockups were rejected —
judged naked on a blank card, and wearing a glossy vocabulary (radial gradients,
blooms, bezels) the app uses nowhere.

The direction is settled: **a keycap**. What is not settled is its numbers, so
this deck is not a gallery of finished treatments to pick from. It is **one
light with every meaningful property on a slider**, and the named treatments
survive only as presets — points in that space you can jump to and move away
from.

## The three slides

All three are `TestBenchSlide` benches driving the same settings bank, so a
tuning dialled on one can be carried to the others without re-learning the
controls. `S` (or the cog) opens a pane's drawer; `Z` flips that pane's theme;
the drawer's **copy to clipboard** serializes the whole tuning as text.

| slide | id | what it is for |
| --- | --- | --- |
| Treatments | `jack-prototypes-treatments` | dialling. Opens keycap against the shipped baseline |
| Year Wall | `jack-prototypes-year-wall` | the hardest case: 365 lights at 13px, light theme against dark |
| Unlit Diagnosis | `jack-prototypes-unlit-diagnosis` | the measurement, live — it answers the sliders |

```
?view=presentation&slide=jack-prototypes-treatments
```

## What is continuous, and what is not

Eighteen sliders, in four groups. **Cell size is one of them**: dial 132px down
to 13px inside a pane and watch the light survive or turn to mush. The readout
under every wall names the app lens that cell size lands on — `13px · year ·
53 × 7` — so the app's four fixed lens sizes become landmarks on a continuous
axis rather than the axis itself.

The headline control is **`unlit ΔL`**: the signed lightness offset of the unlit
fill from `--paper`, crossing zero. Drag it negative and Minesweeper appears;
drag it positive and the cell becomes an opening in the sheet. The diagnosis
slide's rows move with it.

Four things stayed discrete, because each is a genuine either/or rather than a
magnitude: `Light` (parametric, or the shipped control), `Unlit fill`
(`paper±ΔL` or `--rule`), `Anchor` (`stable` or `literal`), and `Lit from`
(`above` / `below` / `none`). They are the mechanisms the diagnosis is about;
making them sliders would blur the distinction the deck exists to show.

## The vocabulary fix

Jack's palette has no "dark end" token: in light theme the dark end is `--ink`
and the light end is `--paper`; in dark theme they are exactly swapped. Naming
that swap once — `--hl-down` / `--hl-up`, in `slides/habitTreatments.css` — is
what lets a light shade consistently. A light that names `--ink` and `--paper`
literally inverts its own metaphor when the theme changes, which is what the
shipped panel does. `Anchor: literal` puts that bug back on demand.

## Working on it

- The parameter space is `slides/habitTuning.ts`; the CSS it drives is
  `slides/habitTreatments.css`. A test asserts every slider lands on a custom
  property the sheet actually reads, so no dial can go inert.
- The live measurement is `slides/habitDiagnosis.ts` — pure, tested, and read by
  both the pane boards and the diagnosis table.
- Every colour is a Jack token, a mix of tokens, or a token with its own
  lightness shifted (`oklch(from var(--paper) …)`). There is no gradient, no hex,
  no bare `oklch()` literal, and tests enforce all of it.
- Walls come from a fixed-seed Markov walk (`slides/habitPattern.ts`), never
  `Math.random` and never the clock, so two tunings are always compared on the
  same wall.
- **Real scale**: the wall is authored at Jack's real pixel sizes, and the
  readout measures what the browser actually laid out. When a pane is narrower
  than the wall the grid squeezes it — the app's own behaviour on a narrow
  stage — and the readout says so in the error register. Drag the seam to widen
  the pane; a 13px year wall needs about 790px.
- A whole-slide root fills its own layout box. `.slide-content` is not a
  positioned ancestor, so an `inset: 0` slide root escapes to the canvas plane
  and paints over its neighbouring cards. Pane boards may be absolute — the test
  bench's `.tb-pane` positions them.
- A deck must not restyle the frame's own classes (`.tb-radio` and friends);
  every bench slide in every deck renders them. Wrap them in something the deck
  owns instead — see `.hls-wide`.
