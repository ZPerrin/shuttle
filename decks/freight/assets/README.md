---
kind: readme
status: living
updated: 2026-07-18
---
# Freight cargo masters

Every asset here is a committed, regenerable master — the authored truth the
deck ships. The authoring tool shows these masters directly; nothing here is
pre-compressed. Packing happens at export, per `decks/freight/deck.export.json`
(WebP q80 for images, AAC 64 kbps for audio, H.264 CRF 26 ≤540p for video), and
the packed bytes are inlined into the exported artifact. No packed files live in
this directory.

The plates and the chime come from a deterministic, zero-dependency generator
that writes straight into this folder; the reel is a synthetic ffmpeg master.

```sh
# plates (PNG · 1280×800) + chime (WAV · 44,100 Hz · mono) masters
node scripts/generate-freight-assets.mjs

# reel.mp4 — the video-cargo master (blue-ink duotone mandelbrot zoom)
ffmpeg -y -f lavfi -i "mandelbrot=size=960x540:rate=24" -t 5 \
  -vf "hue=s=0,curves=r='0/0.05 0.5/0.32 1/0.94':g='0/0.07 0.5/0.40 1/0.96':b='0/0.13 0.5/0.56 1/0.99'" \
  -c:v libx264 -crf 18 -preset slow -pix_fmt yuv420p decks/freight/assets/reel.mp4
```
