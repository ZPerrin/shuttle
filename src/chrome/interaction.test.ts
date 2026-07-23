import { describe, expect, it } from "vitest";
import { clientPointInLayout, descendantRectInLayout } from "./interaction";

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    toJSON: () => ({}),
  } as DOMRect;
}

describe("the-lab layout-space projection", () => {
  it("projects the same pointer position at every canvas zoom", () => {
    const atFullScale = {
      clientWidth: 480,
      clientHeight: 540,
      clientLeft: 0,
      clientTop: 0,
      offsetWidth: 480,
      offsetHeight: 540,
      getBoundingClientRect: () => rect(100, 80, 480, 540),
    };
    const atHalfScale = {
      clientWidth: 480,
      clientHeight: 540,
      clientLeft: 0,
      clientTop: 0,
      offsetWidth: 480,
      offsetHeight: 540,
      getBoundingClientRect: () => rect(100, 80, 240, 270),
    };

    expect(clientPointInLayout(atFullScale, { x: 220, y: 215 })).toEqual({ x: 120, y: 135 });
    expect(clientPointInLayout(atHalfScale, { x: 160, y: 147.5 })).toEqual({ x: 120, y: 135 });
  });

  it("projects measured controls back into the pane's layout space", () => {
    const pane = {
      clientWidth: 480,
      clientHeight: 540,
      clientLeft: 0,
      clientTop: 0,
      offsetWidth: 480,
      offsetHeight: 540,
      getBoundingClientRect: () => rect(100, 80, 240, 270),
    };
    const control = {
      getBoundingClientRect: () => rect(120, 300, 80, 24),
    };

    expect(descendantRectInLayout(pane, control)).toEqual({
      x: 40,
      y: 440,
      width: 160,
      height: 48,
    });
  });

  it("removes the pane divider border from projected coordinates", () => {
    const pane = {
      clientWidth: 422,
      clientHeight: 426,
      clientLeft: 1,
      clientTop: 0,
      offsetWidth: 423,
      offsetHeight: 426,
      getBoundingClientRect: () => rect(100, 80, 211.5, 213),
    };

    const point = clientPointInLayout(pane, { x: 142.7, y: 135 });

    expect(point.x).toBeCloseTo(84.4);
    expect(point.y).toBe(110);
  });
});
