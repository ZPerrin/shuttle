// src/drawing/anchorMath.test.ts
import { describe, expect, it } from "vitest";
import {
  centerAxis,
  sceneToSvg,
  svgAnchorToScroll,
  svgToScene,
  viewportCenterToSvgAnchor,
  type SceneBounds,
} from "./anchorMath";

// Deterministic PRNG (mulberry32) — no external property-testing lib is
// installed, so sampled-value roundtrips are hand-rolled: same seed every
// run, wide-ranging values, no flakiness.
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20260723);
const inRange = (min: number, max: number) => min + rand() * (max - min);

describe("sceneToSvg / svgToScene", () => {
  it("are exact inverses on sampled points, bounds, and paddings", () => {
    for (let i = 0; i < 200; i++) {
      const scene = { x: inRange(-5000, 5000), y: inRange(-5000, 5000) };
      const min = { x: inRange(-5000, 5000), y: inRange(-5000, 5000) };
      const padding = inRange(0, 50);
      const svg = sceneToSvg(scene, min, padding);
      const roundtripped = svgToScene(svg, min, padding);
      expect(roundtripped.x).toBeCloseTo(scene.x, 9);
      expect(roundtripped.y).toBeCloseTo(scene.y, 9);
    }
  });

  it("pins the known padding-10 case (exportToSvg's own default)", () => {
    const svg = sceneToSvg({ x: 100, y: 50 }, { x: 20, y: 10 }, 10);
    expect(svg).toEqual({ x: 90, y: 50 });
    expect(svgToScene(svg, { x: 20, y: 10 }, 10)).toEqual({ x: 100, y: 50 });
  });
});

describe("centerAxis", () => {
  it("is a self-inverse (involution) on sampled values", () => {
    for (let i = 0; i < 200; i++) {
      const value = inRange(-5000, 5000);
      const size = inRange(1, 4000);
      const zoom = inRange(0.1, 30);
      const once = centerAxis(value, size, zoom);
      const twice = centerAxis(once, size, zoom);
      expect(twice).toBeCloseTo(value, 9);
    }
  });
});

describe("viewportCenterToSvgAnchor / svgAnchorToScroll", () => {
  it("roundtrip scroll -> anchor -> scroll on sampled viewports", () => {
    for (let i = 0; i < 200; i++) {
      const width = inRange(200, 3000);
      const height = inRange(200, 3000);
      const zoom = inRange(0.1, 30);
      const scrollX = inRange(-5000, 5000);
      const scrollY = inRange(-5000, 5000);
      const bounds: SceneBounds = { minX: inRange(-5000, 5000), minY: inRange(-5000, 5000) };
      const padding = inRange(0, 50);

      const anchor = viewportCenterToSvgAnchor(
        { width, height, zoom, scrollX, scrollY },
        bounds,
        padding,
      );
      expect(anchor.zoom).toBe(zoom);

      const scroll = svgAnchorToScroll(anchor, { width, height }, bounds, padding);
      expect(scroll.scrollX).toBeCloseTo(scrollX, 9);
      expect(scroll.scrollY).toBeCloseTo(scrollY, 9);
    }
  });
});
