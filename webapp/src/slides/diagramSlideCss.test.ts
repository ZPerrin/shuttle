import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.resolve(__dirname, "./DiagramSlide.css"), "utf8");

/**
 * A stylesheet contract, because jsdom computes no layout and no filters —
 * the cost this guards against is a WebKit repaint, which only a real browser
 * would show. The tests pin the RELATIONSHIP: whatever the hover affordance
 * becomes, a running gesture must switch it off.
 */
describe("diagram hover affordance during a gesture", () => {
  it("neutralizes the hover filter while gesturing", () => {
    // A drop-shadow on an SVG group repaints every frame of a zoom, and the
    // world scaling under a stationary cursor makes :hover flicker on and off
    // the whole time. In WebKit that drops enough frames to read as a
    // stepping zoom — smooth over blank space, choppy over a bound shape.
    expect(css).toMatch(
      /\.diagram-slide-canvas\.is-gesturing \[data-bound-slides\]:hover\s*\{[^}]*filter:\s*none/,
    );
  });

  it("neutralizes the hover transform while gesturing", () => {
    expect(css).toMatch(
      /\.diagram-slide-canvas\.is-gesturing \[data-bound-slides\]:hover \[data-content\]\s*\{[^}]*transform:\s*none/,
    );
  });

  it("stops the transitions those two would otherwise animate", () => {
    // Without this the frozen states still ease in and out on every flicker,
    // which is the thrash rather than the end state.
    expect(css).toMatch(/\.diagram-slide-canvas\.is-gesturing[^{]*\{[^}]*transition:\s*none/);
  });

  it("still ships the hover affordance itself — this suppresses, never removes", () => {
    expect(css).toMatch(/\[data-bound-slides\]:hover\s*\{[^}]*filter:\s*drop-shadow/);
  });
});
