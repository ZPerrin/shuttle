import { describe, expect, it } from "vitest";
import { easeFromCss } from "./motionCurves";

/**
 * Independent reference solver for cubic-bezier(x1,y1,x2,y2) at parameter t,
 * via bisection rather than the production module's Newton-Raphson — a
 * different numerical method so the table below cross-checks the solver
 * instead of restating it.
 */
function referenceEase(x1: number, y1: number, x2: number, y2: number, t: number): number {
  const ax = 3 * x1 - 3 * x2 + 1;
  const bx = 3 * x2 - 6 * x1;
  const cx = 3 * x1;
  const ay = 3 * y1 - 3 * y2 + 1;
  const by = 3 * y2 - 6 * y1;
  const cy = 3 * y1;
  const sampleX = (u: number) => ((ax * u + bx) * u + cx) * u;
  const sampleY = (u: number) => ((ay * u + by) * u + cy) * u;

  if (t <= 0) return 0;
  if (t >= 1) return 1;

  let lower = 0;
  let upper = 1;
  let u = t;

  for (let i = 0; i < 100; i += 1) {
    u = (lower + upper) / 2;
    const x = sampleX(u);

    if (Math.abs(x - t) < 1e-10) {
      break;
    }
    if (x < t) {
      lower = u;
    } else {
      upper = u;
    }
  }

  return sampleY(u);
}

describe("easeFromCss", () => {
  it("throws for a string that is not a cubic-bezier timing function", () => {
    expect(() => easeFromCss("ease-in-out")).toThrow(/Not a cubic-bezier/);
    expect(() => easeFromCss("linear")).toThrow(/Not a cubic-bezier/);
  });

  it.each([
    { name: "linear-equivalent (0,0,1,1)", css: "cubic-bezier(0, 0, 1, 1)" },
    { name: "symmetric (0.3,0.3,0.7,0.7)", css: "cubic-bezier(0.3, 0.3, 0.7, 0.7)" },
  ])("$name resolves to the identity curve y(t) = t", ({ css }) => {
    const ease = easeFromCss(css);

    for (const t of [0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1]) {
      expect(ease(t)).toBeCloseTo(t, 4);
    }
  });

  it.each([
    { name: "ease", css: "cubic-bezier(0.25, 0.1, 0.25, 1)", x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 },
    { name: "ease-in", css: "cubic-bezier(0.42, 0, 1, 1)", x1: 0.42, y1: 0, x2: 1, y2: 1 },
    { name: "ease-out", css: "cubic-bezier(0, 0, 0.58, 1)", x1: 0, y1: 0, x2: 0.58, y2: 1 },
    {
      name: "ease-in-out",
      css: "cubic-bezier(0.42, 0, 0.58, 1)",
      x1: 0.42,
      y1: 0,
      x2: 0.58,
      y2: 1,
    },
  ])("$name matches an independently-solved bisection reference across sample inputs", ({
    css,
    x1,
    y1,
    x2,
    y2,
  }) => {
    const ease = easeFromCss(css);

    for (const t of [0, 0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95, 1]) {
      expect(ease(t)).toBeCloseTo(referenceEase(x1, y1, x2, y2, t), 4);
    }
  });

  it.each([
    { name: "ease", css: "cubic-bezier(0.25, 0.1, 0.25, 1)" },
    { name: "ease-in", css: "cubic-bezier(0.42, 0, 1, 1)" },
    { name: "ease-out", css: "cubic-bezier(0, 0, 0.58, 1)" },
    { name: "ease-in-out", css: "cubic-bezier(0.42, 0, 0.58, 1)" },
  ])("$name has endpoints y(0) = 0 and y(1) = 1", ({ css }) => {
    const ease = easeFromCss(css);

    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
  });

  it.each([
    { name: "ease", css: "cubic-bezier(0.25, 0.1, 0.25, 1)" },
    { name: "ease-in", css: "cubic-bezier(0.42, 0, 1, 1)" },
    { name: "ease-out", css: "cubic-bezier(0, 0, 0.58, 1)" },
    { name: "ease-in-out", css: "cubic-bezier(0.42, 0, 0.58, 1)" },
  ])("$name is monotonically non-decreasing across [0, 1]", ({ css }) => {
    const ease = easeFromCss(css);
    const samples = Array.from({ length: 21 }, (_, i) => ease(i / 20));

    for (let i = 1; i < samples.length; i += 1) {
      expect(samples[i]).toBeGreaterThanOrEqual(samples[i - 1] - 1e-9);
    }
  });

  it("handles negative-y control points (an overshoot/back-style curve)", () => {
    // y1 < 0 sends the curve below 0 before settling — a real-world "back"
    // easing shape, and a case where sampleY is not monotonic even though
    // sampleX (and therefore the Newton-Raphson root-find) still is.
    const ease = easeFromCss("cubic-bezier(0.68, -0.55, 0.27, 1.55)");

    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.1)).toBeCloseTo(referenceEase(0.68, -0.55, 0.27, 1.55, 0.1), 4);
    expect(ease(0.9)).toBeCloseTo(referenceEase(0.68, -0.55, 0.27, 1.55, 0.9), 4);
  });
});
