/**
 * JS evaluation of CSS cubic-bezier timing functions, so a viewport flight can
 * run the exact curve the compositor uses for a CSS transition. Coupled
 * transitions (camera pan + card glide) must share one curve — two different
 * easings summed on screen read as jitter.
 */

type Ease = (t: number) => number;

/** Standard CSS cubic-bezier(x1, y1, x2, y2): solve x(u) = t for u, return y(u). */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): Ease {
  const ax = 3 * x1 - 3 * x2 + 1;
  const bx = 3 * x2 - 6 * x1;
  const cx = 3 * x1;
  const ay = 3 * y1 - 3 * y2 + 1;
  const by = 3 * y2 - 6 * y1;
  const cy = 3 * y1;

  const sampleX = (u: number) => ((ax * u + bx) * u + cx) * u;
  const sampleY = (u: number) => ((ay * u + by) * u + cy) * u;
  const sampleDX = (u: number) => (3 * ax * u + 2 * bx) * u + cx;

  return (t: number): number => {
    if (t <= 0) {
      return 0;
    }
    if (t >= 1) {
      return 1;
    }

    // Newton-Raphson, falling back to bisection when the slope goes flat.
    let u = t;

    for (let i = 0; i < 8; i += 1) {
      const x = sampleX(u) - t;

      if (Math.abs(x) < 1e-6) {
        return sampleY(u);
      }

      const dx = sampleDX(u);

      if (Math.abs(dx) < 1e-6) {
        break;
      }

      u -= x / dx;
    }

    let lower = 0;
    let upper = 1;
    u = t;

    while (upper - lower > 1e-6) {
      if (sampleX(u) < t) {
        lower = u;
      } else {
        upper = u;
      }
      u = (lower + upper) / 2;
    }

    return sampleY(u);
  };
}

/** Parse a CSS `cubic-bezier(a, b, c, d)` string into its JS evaluator. */
export function easeFromCss(css: string): Ease {
  const match = css.match(
    /cubic-bezier\(\s*([\d.eE+-]+)\s*,\s*([\d.eE+-]+)\s*,\s*([\d.eE+-]+)\s*,\s*([\d.eE+-]+)\s*\)/,
  );

  if (!match) {
    throw new Error(`Not a cubic-bezier timing function: "${css}"`);
  }

  const [x1, y1, x2, y2] = match.slice(1).map(Number);

  return cubicBezier(x1, y1, x2, y2);
}
