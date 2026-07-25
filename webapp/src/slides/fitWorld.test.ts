import { describe, expect, it } from "vitest";
import {
  absoluteZoomPercent,
  clampDiagramView,
  clampEditorZoom,
  continuityView,
  fitWorld,
  parseSvgSize,
} from "./fitWorld";

describe("fitWorld", () => {
  it("letterboxes a wide world into a tall container", () => {
    const fit = fitWorld({ width: 200, height: 100 }, 100, 100);
    expect(fit.scale).toBe(0.5);
    expect(fit.left).toBe(0);
    expect(fit.top).toBe(25);
  });

  it("centers a small world in a large container", () => {
    const fit = fitWorld({ width: 100, height: 100 }, 300, 200);
    expect(fit.scale).toBe(2);
    expect(fit.left).toBe(50);
    expect(fit.top).toBe(0);
  });

  it("clamps an oversized fit instead of blowing up", () => {
    const fit = fitWorld({ width: 100, height: 50 }, 2000, 2000);
    // Uncapped this would be min(20, 40) = 20 (2000%); the cap wins instead.
    expect(fit.scale).toBe(8);
  });

  it("contain-fits a near-zero world instead of falling back to 1:1", () => {
    // DrawingSurface.save()'s element-count guard is the primary defense
    // against an empty scene's ~20x20 export now, so a 20x20 world just
    // contain-fits like any other world — MAX_FIT_SCALE (not a 1:1
    // fallback) is what keeps this from reproducing the operator's reported
    // 2700–6000%.
    const fit = fitWorld({ width: 20, height: 20 }, 960, 540);
    expect(fit.scale).toBe(8);
    expect(fit.left).toBe(400);
    expect(fit.top).toBe(190);
  });

  it("contain-fits a thin-but-real drawing (e.g. a wide flat strip) instead of rejecting it", () => {
    // A single horizontal line or wide flat strip is short in one axis only
    // — legitimate drawn content, not the empty-scene degenerate case.
    const fit = fitWorld({ width: 800, height: 25 }, 1000, 500);
    expect(fit.scale).toBe(Math.min(1000 / 800, 500 / 25, 8));
    expect(Number.isFinite(fit.left)).toBe(true);
    expect(Number.isFinite(fit.top)).toBe(true);
  });

  it("stays at scale 0 (not NaN/Infinity) when the container is zero-sized (0x0 mount)", () => {
    // An unmeasured 0x0 mount is a container-side degeneracy, not a world-side
    // one — a real world just contain-fits to nothing yet, same as always.
    const fit = fitWorld({ width: 960, height: 540 }, 0, 0);
    expect(fit.scale).toBe(0);
    expect(fit.left).toBe(0);
    expect(fit.top).toBe(0);
  });

  it("falls back to a safe 1:1/centered fit for a non-finite world (malformed viewBox numeral)", () => {
    // parseSvgSize's [\d.]+ class accepts "1.2.3" -> NaN via Number(). A NaN
    // world must not flow through Math.min into a NaN scale — that would
    // reach clampEditorZoom, the app's single zoom-write chokepoint, and
    // write NaN straight into Excalidraw's appState.
    const fit = fitWorld({ width: NaN, height: 540 }, 960, 540);
    expect(fit.scale).toBe(1);
    expect(fit.left).toBe(0);
    expect(fit.top).toBe(0);
  });

  it("falls back safely for an infinite world dimension too", () => {
    const fit = fitWorld({ width: Infinity, height: 540 }, 960, 540);
    expect(fit.scale).toBe(1);
    expect(Number.isFinite(fit.left)).toBe(true);
    expect(Number.isFinite(fit.top)).toBe(true);
  });
});

describe("parseSvgSize", () => {
  it("reads width/height from the viewBox", () => {
    expect(parseSvgSize('<svg viewBox="0 0 640 480"></svg>')).toEqual({ width: 640, height: 480 });
  });

  it("falls back to 1600x900 when no viewBox parses", () => {
    expect(parseSvgSize("<svg></svg>")).toEqual({ width: 1600, height: 900 });
  });
});

describe("absoluteZoomPercent", () => {
  it("multiplies fit and view scale into a whole-number percent", () => {
    expect(absoluteZoomPercent(0.5, 2)).toBe(100);
    expect(absoluteZoomPercent(0.8, 1.25)).toBe(100);
    expect(absoluteZoomPercent(0.5, 1)).toBe(50);
  });
});

describe("clampEditorZoom", () => {
  it("passes through values already inside Excalidraw's own zoom range", () => {
    expect(clampEditorZoom(1)).toBe(1);
    expect(clampEditorZoom(0.5)).toBe(0.5);
  });

  it("clamps above Excalidraw's 3000% ceiling", () => {
    // The operator's reported 5400-6000% is exactly this class of value —
    // an unclamped write of a blown-up anchor zoom straight into appState.
    expect(clampEditorZoom(60)).toBe(30);
    expect(clampEditorZoom(54)).toBe(30);
  });

  it("clamps below the 10% floor", () => {
    expect(clampEditorZoom(0.01)).toBe(0.1);
    expect(clampEditorZoom(0)).toBe(0.1);
  });
});

describe("continuityView", () => {
  it("lands the anchor at the container center, at total-zoom parity", () => {
    const fit = { scale: 0.5, left: 0, top: 25, width: 100, height: 100 };
    const view = continuityView(fit, 100, 100, { x: 40, y: 30, zoom: 1 });
    expect(view.scale).toBe(2);
    // Preview screen position of the anchor: fit.left/top + view.x/y +
    // anchor * (fit.scale * view.scale) must land at the container center.
    expect(fit.left + view.x + 40 * fit.scale * view.scale).toBe(50);
    expect(fit.top + view.y + 30 * fit.scale * view.scale).toBe(50);
  });

  it("stays finite when the fit is degenerate (scale 0)", () => {
    const fit = { scale: 0, left: 0, top: 0, width: 100, height: 100 };
    const view = continuityView(fit, 100, 100, { x: 40, y: 30, zoom: 1 });
    expect(view.scale).toBe(1);
    expect(Number.isFinite(view.x)).toBe(true);
    expect(Number.isFinite(view.y)).toBe(true);
  });
});

// The preview's zoom bounds are ABSOLUTE (what the readout shows), not a
// multiplier over fit — bounding the multiplier made how far you could pull
// back depend on how much fit had already magnified the drawing.
describe("clampDiagramView", () => {
  it("gives the same absolute floor whatever scale the drawing fits at", () => {
    // A card-sized fit and a wide-window fit of the same drawing must bottom
    // out at the same absolute zoom, not at the same multiplier.
    expect(clampDiagramView(0.001, 1.32) * 1.32).toBeCloseTo(0.15, 6);
    expect(clampDiagramView(0.001, 3.6) * 3.6).toBeCloseTo(0.15, 6);
  });

  it("gives the same absolute ceiling whatever scale the drawing fits at", () => {
    expect(clampDiagramView(1000, 1.32) * 1.32).toBeCloseTo(8, 6);
    expect(clampDiagramView(1000, 3.6) * 3.6).toBeCloseTo(8, 6);
  });

  it("leaves fit itself reachable even when fit already exceeds the bounds", () => {
    // A drawing that fits at 12x is already past the ceiling; its own resting
    // view must not become illegal.
    expect(clampDiagramView(1, 12)).toBe(1);
    expect(clampDiagramView(1, 0.05)).toBe(1);
  });

  it("passes an in-range scale through untouched", () => {
    expect(clampDiagramView(1.7, 1.32)).toBe(1.7);
  });

  it("falls back to a bare clamp when fit is degenerate", () => {
    // jsdom lays the canvas out at 0x0, so fit.scale is 0 there.
    expect(clampDiagramView(1, 0)).toBe(1);
    expect(clampDiagramView(0.001, 0)).toBeCloseTo(0.15, 6);
    expect(clampDiagramView(1000, Number.NaN)).toBeCloseTo(8, 6);
  });
});
