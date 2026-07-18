---
kind: readme
status: living
updated: 2026-07-18
---
# Freight cargo provenance

Every asset here is synthetic and regenerable — ffmpeg (with `aac_at`) and `cwebp` are
the bench tools; no raw masters are committed (the posture the deck itself teaches).
Comparison pairs are encoded from one identical master so the scale weighs honestly.

The scale's deliberate exceptions: `scale-motion.gif`, `scale-plate.png`, and
`scale-tone.wav` are heavy crates committed on purpose, as exhibits the scale slide
weighs against their compressed twins.

```sh
# content cargo — plates + chime masters (PNG/WAV) from the deterministic
# zero-dependency generator, compressed here per the doctrine; masters stay
# on the bench
node scripts/generate-freight-assets.mjs /tmp/freight-bench
cwebp -q 80 /tmp/freight-bench/plate-ridgeline.png -o plate-ridgeline.webp
cwebp -q 80 /tmp/freight-bench/plate-orb.png -o plate-orb.webp
cwebp -q 80 /tmp/freight-bench/plate-dunes.png -o plate-dunes.webp
ffmpeg -i /tmp/freight-bench/chime.wav -c:a aac_at -b:a 64k chime.m4a
# reel.mp4 — the video-cargo proof (blue-ink duotone mandelbrot zoom)
ffmpeg -f lavfi -i "mandelbrot=size=720x450:rate=24" -t 5 \
  -vf "hue=s=0,curves=r='0/0.05 0.5/0.32 1/0.94':g='0/0.07 0.5/0.40 1/0.96':b='0/0.13 0.5/0.56 1/0.99'" \
  -c:v libx264 -crf 28 -preset slow -pix_fmt yuv420p reel.mp4

# scale-motion pair — same lossless master, two containers
ffmpeg -f lavfi -i "gradients=size=400x250:rate=10:speed=0.04:nb_colors=3:c0=0x1B2A4A:c1=0x8FA3C8:c2=0xC9A86A" \
  -t 3 -c:v libx264 -qp 0 -pix_fmt yuv444p motion-master.mkv
ffmpeg -i motion-master.mkv \
  -vf "split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=3" scale-motion.gif
ffmpeg -i motion-master.mkv -c:v libx264 -crf 26 -preset slow -pix_fmt yuv420p scale-motion.mp4

# scale-plate pair — one frame of the same duotone set, PNG master vs WebP q80
ffmpeg -f lavfi -i "mandelbrot=size=640x400:rate=30" -ss 4 -frames:v 1 \
  -vf "hue=s=0,curves=r='0/0.05 0.5/0.32 1/0.94':g='0/0.07 0.5/0.40 1/0.96':b='0/0.13 0.5/0.56 1/0.99'" scale-plate.png
cwebp -q 80 scale-plate.png -o scale-plate.webp

# scale-tone pair — one synthesized E-major bell, PCM vs AAC
ffmpeg -f lavfi -i "aevalsrc=exprs='0.32*exp(-2.2*t)*(sin(2*PI*329.63*t)+0.7*sin(2*PI*415.3*t)+0.6*sin(2*PI*493.88*t)+0.35*sin(2*PI*659.26*t))':s=22050:c=mono" \
  -t 2.8 -c:a pcm_s16le scale-tone.wav
ffmpeg -i scale-tone.wav -c:a aac_at -b:a 64k scale-tone.m4a
```
