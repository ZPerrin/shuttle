import { describe, expect, it } from "vitest";
import { fitWorld, parseSvgSize } from "./fitWorld";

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
});

describe("parseSvgSize", () => {
  it("reads width/height from the viewBox", () => {
    expect(parseSvgSize('<svg viewBox="0 0 640 480"></svg>')).toEqual({ width: 640, height: 480 });
  });

  it("falls back to 1600x900 when no viewBox parses", () => {
    expect(parseSvgSize("<svg></svg>")).toEqual({ width: 1600, height: 900 });
  });
});
