---
kind: design
status: living
updated: 2026-07-18
---
# The attention field

How the canvas knows — and shows — where attention is. Landed with the O5 chrome polish slice; the model is deliberately a recorder-ready seam for representation-learning work later (synapse roadmap O8).

## The lens

Visual focus states are not styling; they are projections of a per-deck scalar field moving on the scene clock. Input events bend the field, the field decays on physics, and every treatment (gaze blob, halo, shader) renders the field rather than owning its own state.

## Field model — `src/canvas/attentionField.ts`

Pure and clock-free (callers pass `now`; tests inject time). Per deck, the value is the capped max of two contributions:

- **Spike** — an impulse decaying exponentially, half-life 3000 ms. Keyboard navigation and click activation land spikes at 1.0.
- **Sustain** — a constant hold while engaged (hover holds 0.7); on release it converts to a spike decaying from the held level, so a let-go hover fades rather than snapping off.

Contributions below 0.02 are pruned on evaluate. The **leader** (which deck owns the gaze) is picked with 0.08 hysteresis, tuned so a fresh keypress outranks a resting pointer for ~2 s before hover reclaims it by recency. `field.subscribe` is the recording seam.

Wiring in `CanvasScene`: events evaluate the field immediately (zero input latency); a 140 ms ticker only advances decay. Hover enter/leave feeds exactly once per transition. The whole system answers to the `A` toggle (`shuttle.attention`, `chrome.attention.toggle`).

## Rendering — the field, rendered

`src/canvas/AttentionLayer.tsx`: a transparent WebGL1 metaball layer under the cards. Every frame it samples the live field through `sampleWells` — each deck ≥ floor becomes a well at its footprint's screen center, radius from its footprint, strength raw from the field. The fragment shader sums inverse-square lobes and skins the result in **Spectra 04's exact material**: the same cosine palette constants, gamma, and hue drift, scaled so a full spike's core traverses ~2.5 palette cycles like the plasma slide's own ball cores. As a well decays through the middle band a radial interference ripple rings outward (silent at spike/sustain strength, gone with the last of the charge). Well positions ease with τ = glide/3, so travel stretches the blob — goop is physics, not choreography.

GL discipline follows PlasmaSlide: canvas minted in-effect (StrictMode), DPR cap 1.5, sleep after 30 idle frames with a 300 ms low-power poll, pause on hidden, `WEBGL_lose_context` on unmount. If GL is unavailable the DOM gaze blob (compositor-only, transform-based) returns, and the per-node CSS glow re-enables — the GL layer suppresses it (`data-attention-layer="gl"`) so the field has one visual voice. A hand-synced copy of the shader lives nowhere else; verify visual states with a pinned-strength harness page rather than racing the decay live.

## Motion doctrine — one clock, named tempos

`src/styles/tokens.ts` `motion` group is the scene's single clock, emitted as CSS vars and parsed back by JS (`src/canvas/motionCurves.ts` evaluates the same cubic-beziers):

- **flight** 480 ms — camera flights
- **glide** 680 ms — card layout moves, route edges
- **gaze** 680 ms — the blob; equals glide so blob, cards, and hop camera move as one
- **micro** 240 ms — settles, shelf rise

Rules: every transition joins a named tempo; coupled transitions (camera + cards + blob) run identical duration *and* curve — deck hops override the camera's default flight tempo with the glide tempo for exactly this reason (two curves superposed read as jitter). Ambient loops (shader wobble, ripple phase) free-run on `u_time`. New motion never mints a literal.
