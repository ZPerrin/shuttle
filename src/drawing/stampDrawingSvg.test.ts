// src/drawing/stampDrawingSvg.test.ts
import { describe, expect, it } from "vitest";
import { stampDrawingSvg } from "./stampDrawingSvg";

// Shape mirrors exportToSvg output: defs + optional background rect, then one
// top-level <g> per non-deleted element in scene order (spike-confirmed).
const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300"><defs></defs><rect x="0" y="0" width="400" height="300" fill="#fff"></rect><g stroke="#000"><rect x="10" y="10" width="100" height="50"></rect></g><g stroke="#000"><rect x="200" y="10" width="100" height="50"></rect></g><g stroke="#000"><ellipse cx="60" cy="200" rx="40" ry="40"></ellipse></g></svg>`;

describe("stampDrawingSvg", () => {
  it("stamps data-element-id on every group, in order", () => {
    const stamped = stampDrawingSvg(svgMarkup, ["a", "b", "c"], {});

    expect(stamped).toContain('data-element-id="a"');
    expect(stamped).toContain('data-element-id="b"');
    expect(stamped).toContain('data-element-id="c"');
    // Order preserved: a's group still contains the first rect.
    expect(stamped.indexOf('data-element-id="a"')).toBeLessThan(stamped.indexOf('x="10"'));
  });

  it("stamps data-bound-slides only on bound groups, space-separated", () => {
    const stamped = stampDrawingSvg(svgMarkup, ["a", "b", "c"], {
      b: { slideIds: ["s1", "s2"] },
    });

    expect(stamped).toContain('data-bound-slides="s1 s2"');
    expect(stamped.match(/data-bound-slides/g)).toHaveLength(1);
  });

  it("ignores bindings whose element no longer exists", () => {
    const stamped = stampDrawingSvg(svgMarkup, ["a", "b", "c"], {
      ghost: { slideIds: ["s1"] },
    });

    expect(stamped).not.toContain("data-bound-slides");
  });

  it("throws on a group/element count mismatch so authoring fails loudly", () => {
    expect(() => stampDrawingSvg(svgMarkup, ["a", "b"], {})).toThrow(/mismatch/);
  });

  it("leaves non-group children (defs, background rect) unstamped", () => {
    const stamped = stampDrawingSvg(svgMarkup, ["a", "b", "c"], {});

    expect(stamped).toContain("<defs");
    expect(stamped.match(/data-element-id/g)).toHaveLength(3);
  });
});
