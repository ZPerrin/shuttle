import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "global.css"), "utf8");

function blockFor(selector: string): string {
  const start = css.indexOf(selector);
  const end = css.indexOf("}", start);

  return css.slice(start, end);
}

describe("global canvas CSS", () => {
  it("keeps pointer-driven canvas motion direct instead of easing every transform update", () => {
    const canvasPlaneBlock = blockFor(".canvas-plane {");

    expect(canvasPlaneBlock).toContain("transition: none;");
    expect(canvasPlaneBlock).not.toContain("transition: transform");
  });

  it("sizes scene content panels from the slide, not the browser viewport", () => {
    const sceneContentBlock = blockFor(".scene > .scene-content,\n.scene > .scene-media {");

    expect(sceneContentBlock).toContain("width: 100%;");
    expect(sceneContentBlock).toContain("max-width: none;");
    expect(sceneContentBlock).not.toContain("100vw");
  });

  it("grounds the presentation stage with an entrance animation", () => {
    const stageBlock = blockFor(".presentation-stage {");

    expect(stageBlock).toContain("animation: stage-enter");
    expect(css).toContain("@keyframes stage-enter");
  });

  it("hides buried stacked scenes' content so the stack reads as card edges", () => {
    const buriedBlock = blockFor(
      ".scene-node-deck-stack:not(.scene-node-active) .scene > *,",
    );

    expect(buriedBlock).toContain("opacity: 0;");
  });

  it("keeps the route ribbon pointer-transparent except its markers", () => {
    const ribbonBlock = blockFor(".route-ribbon {");
    const markerBlock = blockFor(".route-ribbon-marker {");

    expect(ribbonBlock).toContain("pointer-events: none;");
    expect(markerBlock).toContain("pointer-events: auto;");
  });

  it("fades the route ribbon at detail zoom", () => {
    expect(css).toContain('[data-scale-band="detail"] .route-ribbon');
  });

  it("scrolls the presenter rail inside its own bounds on narrow screens", () => {
    const railBlock = blockFor(".presenter-rail {");

    expect(railBlock).toContain("overflow-x: auto;");
    expect(railBlock).toContain("max-width:");
  });

  it("docks the rail and chrome in one column so they can never overlap", () => {
    const dockBlock = blockFor(".workbench-dock {");
    const railBlock = blockFor(".presenter-rail {");

    // The chrome's height varies as it wraps; a fixed bottom offset on the
    // rail would ride up behind it. The dock stacks them instead.
    expect(dockBlock).toContain("flex-direction: column;");
    expect(railBlock).not.toContain("position: absolute;");
    expect(railBlock).not.toContain("bottom:");
  });

  it("keeps scene panel styles from overriding root scene shells", () => {
    expect(css).not.toContain(".scene-content,\n.scene-media {");
    expect(css).not.toContain(".scene-content,\n.scene-accent,\n.scene-media {");
    expect(css).toContain(".scene > .scene-content,\n.scene > .scene-media {");
  });
});
