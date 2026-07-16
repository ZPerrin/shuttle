import { describe, expect, it } from "vitest";
import type { SlideDefinition } from "../slides/types";
import {
  screenPointToCanvasPoint,
  slideAtScreenPoint,
  viewportForSlideAtScale,
  viewportTargetForSlideFrame,
  viewportTargetForSlides,
} from "./projection";

const originSlide: SlideDefinition = {
  id: "origin",
  x: 0,
  y: 0,
  width: 960,
  height: 540,
};

describe("projection", () => {
  it("converts a screen attention point into canvas coordinates", () => {
    expect(
      screenPointToCanvasPoint({
        viewport: { x: -100, y: 50, scale: 2 },
        point: { x: 500, y: 300 },
      }),
    ).toEqual({ x: 300, y: 125 });
  });

  it("creates a viewport target that fits a slide inside the viewport", () => {
    expect(
      viewportTargetForSlideFrame({
        slide: originSlide,
        viewportSize: { width: 1200, height: 800 },
        padding: 32,
      }),
    ).toEqual({
      id: "origin-frame",
      x: 480,
      y: 270,
      scale: 1.1833,
    });
  });

  it("creates a viewport centered on a slide at a requested scale", () => {
    expect(
      viewportForSlideAtScale({
        slide: originSlide,
        viewportSize: { width: 1024, height: 768 },
        scale: 0.5,
      }),
    ).toEqual({
      x: 272,
      y: 249,
      scale: 0.5,
    });
  });

  it("finds a slide under a screen point", () => {
    const annotationSlide: SlideDefinition = {
      id: "annotation",
      x: 1200,
      y: 120,
      width: 720,
      height: 420,
    };

    expect(
      slideAtScreenPoint({
        slides: [originSlide, annotationSlide],
        viewport: { x: -100, y: -40, scale: 0.5 },
        point: { x: 560, y: 120 },
      })?.id,
    ).toBe("annotation");
  });

  it("creates an overview viewport target for a laid out slide collection", () => {
    expect(
      viewportTargetForSlides({
        slides: [
          { ...originSlide, x: 0, y: 0 },
          { ...originSlide, id: "data", x: 1056, y: 0 },
        ],
        viewportSize: { width: 1280, height: 720 },
        padding: 64,
        id: "deck-row",
      }),
    ).toEqual({
      id: "deck-row",
      x: 1008,
      y: 270,
      scale: 0.5714,
    });
  });
});
