---
kind: plan
status: living
updated: 2026-07-16
---
# Freight — the packaging showcase deck

A maintained deck that demonstrates artifact packaging by being exported: it proves video cargo and settles the compression posture for images, audio, and video. Payload proved bundling (images and sound ride inside the single file); freight settles how heavy media travels light. The operator's precedent — hand-compressing images to WebP for the first shipped work presentation — becomes doctrine here.

## Compression posture (the decision this deck settles)

- **Compress at authoring time; presentations commit only compressed cargo.** ffmpeg and cwebp are the bench tools. Raw masters stay out of the repo — regenerate from sources or keep them beside, not inside.
- **Formats:** images → WebP (lossy ~q80 for photographic content; lossless WebP or PNG for flat/UI art). Audio → AAC-LC `.m4a` (~96–128 kbps stereo, less for mono; universal, Safari included). Video → H.264 MP4, `yuv420p`, CRF ~24–28, slide-scale resolution (≤~960 px wide), muted autoplay loops preferred. VP9/AV1 and Opus stay opt-in upgrades until a deck's audience is known to exclude older Safari.
- **The ×4/3 rule:** the artifact inlines cargo as base64 data URIs, so every committed byte ships at roughly 4/3 weight. Budget thinking happens against encoded size × 1.33.
- **Wire format is not posture:** dev serves `http:` URLs, the artifact carries `data:` URIs. Content code weighs and decodes cargo via `fetch(url)` and never parses the URL — payload's rule holds unchanged for video.

## The deck

id `freight`, title **Freight** — the cargo-metaphor family continues from payload. Row layout at payload stride, three slides:

1. **freight-doctrine** — the packing doctrine as a placard: the posture table (kind / format / why), the ×4/3 rule, compress-at-authoring-time. Pure typographic slide, no cargo.
2. **freight-reel** — the video-cargo proof: a bundled H.264 MP4 in an inline `<video muted loop playsInline>`, fenced play/pause control, runtime-measured byte weight, and a wire-format readout (`http:` in dev, `data:` in the artifact).
3. **freight-scale** — same cargo, two crates, three rows: one image as PNG vs WebP, one sound as WAV vs M4A, one motion clip as GIF vs MP4 — every weight measured live by `fetch`, bars proportional to bytes. The uncompressed forms are deliberate exhibits (kept small), not posture violations: the showcase commits specimens so the scale can weigh them honestly.

## Cargo (all synthetic, authored here)

- `reel.mp4` — procedural motion (ffmpeg-generated), ~6 s, ~960×600, H.264 CRF ~26; target ≤600 KB.
- `scale-motion.gif` + `scale-motion.mp4` — the same short clip both ways; GIF small-framed and low-fps to stay ≤~1 MB.
- `scale-plate.png` + `scale-plate.webp` — the same frame, PNG master vs WebP ~q80.
- `scale-tone.wav` + `scale-tone.m4a` — the same synthesized sound, mono WAV vs AAC.

Total committed cargo target ≤~2.5 MB, so the artifact stays a few MB after inlining.

## Engineering constraints

- Registration scaffold (valid `deck.meta.json` + minimal `index.ts`) lands and passes the gate before any slide authoring — the registry glob is eager (warp.md experiment).
- Pointer fencing on every control, payload's `stopGesture` pattern.
- `searchText` clear of reserved terms: starfield, great dying, instrument.
- jsdom cannot decode media: the deck test asserts structure (route, layout, targets, search text) only; media behavior is browser evidence.
- StrictMode double-effects are dev-only: verify video-element effects on the dev surface; the artifact check proves packaging, not effect hygiene.
- Videos ship without the `controls` attribute (custom fenced controls); `preload="auto"` is free since the bytes are already local.

## Verification

- Gate from the worktree root: `npx tsc -b && npm test`.
- Dev surface on `dev-packaging-showcase-deck` (port 5193): in-page probe, state readout, video plays (judge by `readyState`/`currentTime` advance after an explicit `play()`, not by visual capture — rAF and CSS animations freeze in the hidden pane).
- Export: `npm run export freight`; serve `dist` via `dist-static` (4189); assert zero media network requests, `<video>` src starts with `data:`, measured weights render.

## Docs ride-along (weave)

- Taxonomy: Cargo row widens to video; the compression posture gets its one-line home.
- Roadmap: the Ideas line retires into Now/done; the Now "produce real slides" item's video/compression tail closes.
