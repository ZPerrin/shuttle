---
kind: readme
status: living
updated: 2026-07-19
---
# Freight cargo masters

Every asset here is a committed, regenerable master — the authored truth the
deck ships. The authoring tool shows these masters directly; nothing here is
pre-compressed. Packing happens at export, per `decks/freight/deck.export.json`
(WebP q80 for images, AAC 64 kbps for audio, H.264 CRF 26 ≤540p **+ AAC** for
video), and the packed bytes are inlined into the exported artifact. No packed
files live in this directory. GIF has no codec path in the export pipeline, so
`loop.gif` passes through and inlines as-is — which is why it is kept short and
small.

Two sources: a deterministic zero-dependency Node script writes the stills and
the chime; ffmpeg writes the reel and its loop. Everything rides the same
blue-ink duotone (deep navy shadows → steel mid → near-white highlights), so the
whole deck reads as one visual family.

```sh
# still-*.png (PNG · 1024×640) + chime.wav (WAV · mono) — deterministic, zero-dep
node scripts/generate-freight-assets.mjs

# reel.mp4 — the video master: a genuine blue-ink Mandelbrot zoom (seahorse
# valley) with an ethereal ambient bed. ~20 s, 640×400, 24 fps, ~2.6 MB.
DUO="hue=s=0,curves=r='0/0.02 0.45/0.12 1/0.92':g='0/0.035 0.45/0.24 1/0.96':b='0/0.11 0.45/0.52 1/1'"
# 1. the ambient track: a soft detuned D-major pad, tremolo + vibrato + echo
ffmpeg -y -f lavfi -i "sine=f=146.83:d=21" -f lavfi -i "sine=f=220:d=21" \
  -f lavfi -i "sine=f=293.66:d=21" -f lavfi -i "sine=f=369.99:d=21" -f lavfi -i "sine=f=587.33:d=21" \
  -filter_complex "[0]volume=0.85[a];[1]volume=0.65[b];[2]volume=0.55[c];[3]volume=0.42[d];[4]volume=0.16,tremolo=f=0.2:d=0.5[e];[a][b][c][d][e]amix=inputs=5:normalize=0,vibrato=f=5.5:d=0.05,tremolo=f=0.12:d=0.3,aecho=0.8:0.9:77|133|211:0.4|0.3|0.2,lowpass=2400,highpass=80,afade=t=in:st=0:d=3,afade=t=out:st=16.5:d=3.5,volume=0.55,alimiter=limit=0.95" \
  -t 20 -c:a aac -b:a 128k ethereal.m4a
# 2. the zoom, duotoned + lightly blurred to tame speckle, muxed with the track
ffmpeg -y -f lavfi -i "mandelbrot=size=640x400:rate=24:start_scale=3:end_scale=0.00003:end_pts=480:maxiter=1600:inner=black:outer=normalized_iteration_count" \
  -i ethereal.m4a -t 20 -vf "$DUO,gblur=sigma=0.75,format=yuv420p" \
  -map 0:v -map 1:a -c:v libx264 -crf 29 -preset slow -c:a aac -b:a 128k -movflags +faststart -shortest decks/freight/assets/reel.mp4

# loop.gif (GIF · 248×154) — a calm forward→reverse boomerang of a mid segment,
# so it never jump-cuts back to the start
ffmpeg -y -ss 7.5 -t 1.6 -i decks/freight/assets/reel.mp4 \
  -filter_complex "[0:v]fps=10,scale=248:154:flags=lanczos,split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1,split[m][n];[m]palettegen=max_colors=32:stats_mode=diff[p];[n][p]paletteuse=dither=bayer:bayer_scale=5[g]" \
  -map "[g]" -loop 0 decks/freight/assets/loop.gif
```
