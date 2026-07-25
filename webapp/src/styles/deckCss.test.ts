import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const decksRoot = path.resolve(__dirname, "../../../decks");
const blankSlideCss = path.resolve(__dirname, "../slides/BlankSlide.css");

// A number immediately followed by a viewport unit — the shape a real CSS
// length takes, so this doesn't false-positive on prose or class names. The
// optional d/s/l prefix covers the dynamic, small and large viewport families
// (dvh, svw, lvmin…): they carry the same window-relative bug as plain vh.
const VIEWPORT_UNIT = /\d(?:[dsl]?v(?:min|max|w|h|i|b))\b/;

function deckCssFiles(): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(decksRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      continue;
    }
    const slidesDir = path.join(decksRoot, entry.name, "slides");
    let slideFiles: string[];
    try {
      slideFiles = readdirSync(slidesDir);
    } catch {
      continue;
    }
    for (const slideFile of slideFiles) {
      if (slideFile.endsWith(".css")) {
        files.push(path.join(slidesDir, slideFile));
      }
    }
  }
  return files;
}

describe("deck stylesheet contract", () => {
  it("recognises every viewport-unit family it claims to guard", () => {
    // A guard that cannot fail is worse than no guard, and the dynamic
    // (dvh), small (svw) and large (lvmin) families carry the same
    // window-relative bug as the classic units.
    for (const length of ["1.15vw", "12vh", "3vmin", "10vmax", "100dvh", "50svw", "8lvmin"]) {
      expect(`height: ${length};`, length).toMatch(VIEWPORT_UNIT);
    }
    for (const safe of ["1.15cqw", "12cqh", "100%", "2rem", "14px"]) {
      expect(`height: ${safe};`, safe).not.toMatch(VIEWPORT_UNIT);
    }
  });

  it("keeps deck CSS off viewport units — a card and the presentation window never share an aspect, so vw/vh/vmin read constant-pixel in one scene or the other; container units (cqw/cqh) are the house answer", () => {
    for (const file of [...deckCssFiles(), blankSlideCss]) {
      const css = readFileSync(file, "utf8");
      expect(css, file).not.toMatch(VIEWPORT_UNIT);
    }
  });
});
