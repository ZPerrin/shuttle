#!/usr/bin/env node
// Deterministic masters for the freight deck's content cargo: three fractal
// still PNGs and a WAV chime, written with zero dependencies so the repo owns
// its assets outright (no licensing, no network). Re-running always reproduces
// identical bytes. These masters are the committed authored truth — they live in
// decks/freight/assets and are what the authoring tool shows. Packing happens at
// export, per decks/freight/deck.export.json; nothing here is pre-compressed.
//
// The reel (reel.mp4) and its loop (loop.gif) are ffmpeg masters this script does
// NOT make — see decks/freight/assets/README.md. The stills share the reel's
// blue-ink duotone so the whole deck still reads as one visual family.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const outDir = process.argv[2] ?? path.join(scriptDir, "..", "decks", "freight", "assets");
mkdirSync(outDir, { recursive: true });

// --- minimal PNG encoder (truecolor RGB, filter 0) -------------------------

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return c >>> 0;
});

function crc32(bytes) {
  let c = 0xffffffff;
  for (const byte of bytes) {
    c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBytes = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])));
  return Buffer.concat([length, typeBytes, data, crc]);
}

function encodePng(width, height, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolor
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y += 1) {
    const row = y * (1 + width * 3);
    raw[row] = 0; // filter: none
    rgb.copy(raw, row + 1, y * width * 3, (y + 1) * width * 3);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// --- deterministic grain ----------------------------------------------------

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function valueNoise2d(seed) {
  const rand = mulberry32(seed);
  const size = 64;
  const grid = Array.from({ length: size * size }, () => rand());
  const at = (x, y) => grid[((y & (size - 1)) * size + (x & (size - 1))) | 0];
  const fade = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = fade(x - x0);
    const fy = fade(y - y0);
    const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx;
    const bottom = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx;
    return top * (1 - fy) + bottom * fy;
  };
}

const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const smooth = (t) => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};
const lerp = (a, b, t) => a + (b - a) * t;

// --- blue-ink duotone -------------------------------------------------------
// The same three control points the reel's ffmpeg curves ride: deep navy in the
// shadows, a steel mid, near-white paper in the highlights (README recipe,
// hue=s=0 then per-channel curves). g in [0,1] is a grayscale level; the ramp
// maps it into ink.
const INK = {
  low: [13, 18, 33],
  mid: [82, 102, 143],
  high: [240, 245, 252],
};

function duotone(g) {
  const t = clamp01(g);
  const [a, b] = t < 0.5 ? [INK.low, INK.mid] : [INK.mid, INK.high];
  const k = smooth(t < 0.5 ? t / 0.5 : (t - 0.5) / 0.5);
  return [
    Math.round(lerp(a[0], b[0], k)),
    Math.round(lerp(a[1], b[1], k)),
    Math.round(lerp(a[2], b[2], k)),
  ];
}

// --- Mandelbrot escape → grayscale level ------------------------------------
// Continuous (smooth) escape time so the halo around the set reads as a clean
// gradient rather than iteration stair-steps. Interior returns 0 (deepest ink);
// the exterior lifts toward the light the closer a point clings to the boundary.
const LOG2 = Math.log(2);

function mandelLevel(cx, cy, maxIter) {
  let zx = 0;
  let zy = 0;
  let iter = 0;
  let m2 = 0;
  while (iter < maxIter) {
    const x2 = zx * zx;
    const y2 = zy * zy;
    m2 = x2 + y2;
    if (m2 > 65536) {
      break;
    }
    zy = 2 * zx * zy + cy;
    zx = x2 - y2 + cx;
    iter += 1;
  }
  if (iter >= maxIter) {
    return 0; // interior: solid ink
  }
  // Smooth iteration count, normalized and gamma-shaped for a luminous edge.
  const nu = iter + 1 - Math.log(Math.log(Math.sqrt(m2)) / LOG2) / LOG2;
  return clamp01(Math.pow(nu / maxIter, 0.5));
}

/**
 * Render one Mandelbrot view into an RGB buffer. `half` is the vertical
 * half-height in the complex plane; the horizontal span follows the aspect so
 * the fractal is never stretched. A faint grain keeps the flats from banding.
 */
function renderMandelbrot(width, height, centerX, centerY, half, maxIter, grain) {
  const rgb = Buffer.alloc(width * height * 3);
  const aspect = width / height;
  const halfX = half * aspect;
  for (let py = 0; py < height; py += 1) {
    const cy = centerY + (py / (height - 1) - 0.5) * 2 * half;
    for (let px = 0; px < width; px += 1) {
      const cx = centerX + (px / (width - 1) - 0.5) * 2 * halfX;
      let g = mandelLevel(cx, cy, maxIter);
      if (grain) {
        g = clamp01(g + (grain(px / 22, py / 22) - 0.5) * 0.05);
      }
      const [r, gg, b] = duotone(g);
      const i = (py * width + px) * 3;
      rgb[i] = r;
      rgb[i + 1] = gg;
      rgb[i + 2] = b;
    }
  }
  return rgb;
}

// --- the three stills, rendered from the zoom -------------------------------

const STILL_W = 1024;
const STILL_H = 640;
const grain = valueNoise2d(0xf01a5701);

const STILLS = [
  // 01 — the whole set, the establishing frame the zoom opens on.
  { file: "still-overview.png", cx: -0.6, cy: 0, half: 1.15, iter: 320 },
  // 02 — Seahorse Valley, where the reel's zoom drops in.
  { file: "still-seahorse.png", cx: -0.743, cy: 0.1265, half: 0.016, iter: 600 },
  // 03 — a spiral deep in the valley, the zoom's landing.
  { file: "still-spiral.png", cx: -0.7436438870, cy: 0.1318259042, half: 0.00032, iter: 1100 },
];

for (const still of STILLS) {
  const rgb = renderMandelbrot(STILL_W, STILL_H, still.cx, still.cy, still.half, still.iter, grain);
  writeFileSync(path.join(outDir, still.file), encodePng(STILL_W, STILL_H, rgb));
}

// (loop.gif is an ffmpeg boomerang of the reel — see README — not made here.)

// --- WAV chime --------------------------------------------------------------

{
  const sampleRate = 44100;
  const seconds = 2.8;
  const total = Math.floor(sampleRate * seconds);
  const samples = new Int16Array(total);
  const partials = [
    { freq: 523.25, gain: 0.42, decay: 2.6 },
    { freq: 659.25, gain: 0.3, decay: 3.1 },
    { freq: 783.99, gain: 0.22, decay: 3.6 },
    { freq: 1567.98, gain: 0.08, decay: 5.2 },
  ];
  for (let i = 0; i < total; i += 1) {
    const t = i / sampleRate;
    let value = 0;
    for (const { freq, gain, decay } of partials) {
      value += gain * Math.sin(2 * Math.PI * freq * t + 0.15 * Math.sin(2 * Math.PI * 5 * t)) * Math.exp(-decay * t);
    }
    const attack = Math.min(1, t / 0.012);
    samples[i] = Math.max(-32768, Math.min(32767, Math.round(value * attack * 32767)));
  }
  const data = Buffer.from(samples.buffer);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(data.length, 40);
  writeFileSync(path.join(outDir, "chime.wav"), Buffer.concat([header, data]));
}

console.log(`Freight masters written to ${outDir}`);
