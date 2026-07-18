#!/usr/bin/env node
// Deterministic masters for the freight deck's content cargo: three PNG plates
// and a WAV chime, written with zero dependencies so the repo owns its assets
// outright (no licensing, no network). Re-running always reproduces identical
// bytes. These masters are the committed authored truth — they live in
// decks/freight/assets and are what the authoring tool shows. Packing happens
// at export, per decks/freight/deck.export.json; nothing here is pre-compressed.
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

// --- deterministic noise --------------------------------------------------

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

function fbm(noise, x, y, octaves) {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;
  for (let i = 0; i < octaves; i += 1) {
    value += amplitude * noise(x * frequency, y * frequency);
    amplitude *= 0.5;
    frequency *= 2;
  }
  return value;
}

const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => [
  Math.round(lerp(a[0], b[0], t)),
  Math.round(lerp(a[1], b[1], t)),
  Math.round(lerp(a[2], b[2], t)),
];

function paint(width, height, shade) {
  const rgb = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = shade(x / width, y / height, x, y);
      const i = (y * width + x) * 3;
      rgb[i] = Math.max(0, Math.min(255, r));
      rgb[i + 1] = Math.max(0, Math.min(255, g));
      rgb[i + 2] = Math.max(0, Math.min(255, b));
    }
  }
  return rgb;
}

const WIDTH = 1280;
const HEIGHT = 800;
const grainNoise = valueNoise2d(0xdeadbe02);

// Plate I — Ridgeline: layered fBm ridges, dusk duotone.
{
  const noise = valueNoise2d(0xdeadbe01);
  const sky = [[26, 18, 52], [242, 166, 90]];
  const layers = [
    { base: 0.42, wobble: 0.16, color: [96, 60, 110] },
    { base: 0.58, wobble: 0.14, color: [58, 38, 84] },
    { base: 0.74, wobble: 0.12, color: [30, 22, 54] },
    { base: 0.88, wobble: 0.1, color: [14, 10, 30] },
  ];
  const rgb = paint(WIDTH, HEIGHT, (u, v) => {
    let color = mix(sky[0], sky[1], Math.pow(v, 1.6));
    const glow = Math.exp(-(((u - 0.62) ** 2) / 0.02 + ((v - 0.52) ** 2) / 0.015));
    color = mix(color, [255, 214, 150], Math.min(1, glow * 0.9));
    for (const [index, layer] of layers.entries()) {
      const ridge = layer.base + (fbm(noise, u * 5 + index * 37, index * 11.7, 5) - 0.5) * layer.wobble * 2;
      if (v > ridge) {
        const depth = Math.min(1, (v - ridge) * 6);
        color = mix(layer.color, mix(layer.color, [0, 0, 0], 0.35), depth);
      }
    }
    return color;
  });
  writeFileSync(path.join(outDir, "plate-ridgeline.png"), encodePng(WIDTH, HEIGHT, rgb));
}

// Plate II — Halftone orb: a shaded sphere rendered as engraving dots.
{
  const rgb = paint(WIDTH, HEIGHT, (u, v, x, y) => {
    const paper = mix([238, 232, 220], [214, 205, 188], fbm(grainNoise, u * 40, v * 40, 2));
    const cx = (u - 0.5) * (WIDTH / HEIGHT);
    const cy = v - 0.5;
    const r = Math.hypot(cx, cy);
    const cell = 7;
    const px = x % cell;
    const py = y % cell;
    const inSphere = r < 0.36;
    if (!inSphere) {
      const ring = Math.abs(r - 0.4) < 0.0022 || Math.abs(r - 0.44) < 0.0012;
      return ring ? [122, 60, 44] : paper;
    }
    const nz = Math.sqrt(Math.max(0, 1 - (cx / 0.36) ** 2 - (cy / 0.36) ** 2));
    const light = Math.max(0, (cx / 0.36) * -0.55 + (cy / 0.36) * -0.45 + nz * 0.72);
    const dotRadius = (1 - Math.pow(light, 0.85)) * (cell * 0.62);
    const inDot = Math.hypot(px - cell / 2, py - cell / 2) < dotRadius;
    return inDot ? [34, 28, 26] : mix(paper, [255, 252, 244], light * 0.4);
  });
  writeFileSync(path.join(outDir, "plate-orb.png"), encodePng(WIDTH, HEIGHT, rgb));
}

// Plate III — Dunes: warped stripe field, warm palette.
{
  const noise = valueNoise2d(0xdeadbe03);
  const rgb = paint(WIDTH, HEIGHT, (u, v) => {
    const warp = fbm(noise, u * 3, v * 3, 4);
    const bands = Math.sin((v * 14 + warp * 6 + u * 2.5) * Math.PI);
    const t = bands * 0.5 + 0.5;
    const dune = mix([172, 96, 54], [246, 196, 128], Math.pow(t, 1.4));
    const shadow = mix(dune, [82, 40, 34], Math.pow(1 - t, 2.2) * 0.7);
    const haze = mix(shadow, [250, 226, 190], Math.pow(1 - v, 2.4) * 0.5);
    return haze;
  });
  writeFileSync(path.join(outDir, "plate-dunes.png"), encodePng(WIDTH, HEIGHT, rgb));
}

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
