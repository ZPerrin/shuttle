import { describe, expect, it } from "vitest";
import { compensateOpenStrip } from "./useChromeDrag";

/**
 * The pure half of the drag controller's open-strip compensation. An open strip
 * slides its tabs inward by `--chr-drawer` on the perpendicular axis (see
 * ChromeSystem.css); measurePane reads that displaced DOM and undoes the slide
 * so drops resolve against the resting geometry. Only the recovery math is
 * tested here — the DOM measurement itself is exercised live, not in a harness.
 */

function rect(x: number, y: number, width: number, height: number) {
  return { x, y, width, height };
}

describe("compensateOpenStrip", () => {
  const drawer = 240;

  it("undoes a left strip's rightward (inward) slide on x", () => {
    // Left strip translates +drawer on x when open; rest is drawer px back.
    expect(compensateOpenStrip(rect(240, 90, 30, 60), "left", drawer)).toEqual(rect(0, 90, 30, 60));
  });

  it("undoes a right strip's leftward (inward) slide on x", () => {
    expect(compensateOpenStrip(rect(130, 90, 30, 60), "right", drawer)).toEqual(rect(370, 90, 30, 60));
  });

  it("undoes a top strip's downward (inward) slide on y", () => {
    expect(compensateOpenStrip(rect(90, 240, 60, 30), "top", drawer)).toEqual(rect(90, 0, 60, 30));
  });

  it("undoes a bottom strip's upward (inward) slide on y", () => {
    expect(compensateOpenStrip(rect(90, 130, 60, 30), "bottom", drawer)).toEqual(rect(90, 370, 60, 30));
  });

  it("only shifts the perpendicular axis — the other coordinate and size hold", () => {
    const left = compensateOpenStrip(rect(240, 42, 30, 55), "left", drawer);
    expect(left.y).toBe(42);
    expect(left.width).toBe(30);
    expect(left.height).toBe(55);

    const bottom = compensateOpenStrip(rect(17, 130, 88, 30), "bottom", drawer);
    expect(bottom.x).toBe(17);
    expect(bottom.width).toBe(88);
    expect(bottom.height).toBe(30);
  });

  it("is a no-op at a zero drawer magnitude", () => {
    expect(compensateOpenStrip(rect(12, 34, 30, 60), "left", 0)).toEqual(rect(12, 34, 30, 60));
  });
});
