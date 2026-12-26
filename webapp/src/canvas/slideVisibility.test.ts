import { describe, expect, it } from "vitest";
import { CANVAS_VISIBILITY_POLICY, nextCanvasVisibility, type VisibilityRect } from "./slideVisibility";

const viewport: VisibilityRect = {
  left: 0,
  top: 0,
  right: 1000,
  bottom: 800,
  width: 1000,
  height: 800,
};

function rect(left: number, top = 0, width = 100, height = 100): VisibilityRect {
  return { left, top, right: left + width, bottom: top + height, width, height };
}

describe("canvas slide visibility policy", () => {
  it("uses a wider exit band than its enter band to avoid boundary thrash", () => {
    const betweenBands = rect(1000 + CANVAS_VISIBILITY_POLICY.enterOverscanPx + 20);

    expect(nextCanvasVisibility({ previous: false, slideRect: betweenBands, viewportRect: viewport }))
      .toBe(false);
    expect(nextCanvasVisibility({ previous: true, slideRect: betweenBands, viewportRect: viewport }))
      .toBe(true);
  });

  it("pauses only after a live slide leaves the exit band", () => {
    const beyondExit = rect(1000 + CANVAS_VISIBILITY_POLICY.exitOverscanPx + 1);

    expect(nextCanvasVisibility({ previous: true, slideRect: beyondExit, viewportRect: viewport }))
      .toBe(false);
  });

  it("keeps startup and headless geometry permissive until there is a real viewport", () => {
    expect(
      nextCanvasVisibility({
        previous: false,
        slideRect: rect(5000),
        viewportRect: { ...viewport, width: 0, height: 0 },
      }),
    ).toBe(true);
  });
});
