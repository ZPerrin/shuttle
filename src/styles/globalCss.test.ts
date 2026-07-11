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
    const sceneContentBlock = blockFor(".scene > .scene-content {");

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
      ".scene-node-deck-stack:not(.scene-node-stack-lead) .scene > * {",
    );

    expect(buriedBlock).toContain("opacity: 0;");
    const buriedNodeBlock = blockFor(
      ".scene-node-deck-stack:not(.scene-node-stack-lead) {",
    );

    expect(buriedNodeBlock).toContain("visibility: hidden;");
    expect(buriedNodeBlock).toContain("pointer-events: none;");
    expect(css).toContain(".scene-node-deck-stack .scene::before,");
    expect(css).toContain(".scene-node-deck-stack .scene::after");
    expect(blockFor(".scene-node-deck-stack .scene {")).toContain("isolation: isolate;");
  });

  it("keeps the route graph pointer-transparent", () => {
    const graphBlock = blockFor(".route-graph {");

    expect(graphBlock).toContain("pointer-events: none;");
  });

  it("fades the route graph at detail zoom and drifts its dashes", () => {
    expect(css).toContain('[data-scale-band="detail"] .route-graph');
    expect(css).toContain("@keyframes route-flow");
    expect(blockFor(".route-graph {")).toContain("animation: route-flow 25s linear infinite;");
    expect(blockFor(".route-graph-edge {")).toContain(
      "stroke-dashoffset: var(--route-flow-offset);",
    );
  });

  it("marks orphaned cards with a dashed shell", () => {
    const orphanBlock = blockFor(".scene-node-orphan .scene {");

    expect(orphanBlock).toContain("border-style: dashed;");
  });

  it("lets the dragged card track the pointer without easing", () => {
    const draggingBlock = blockFor(".scene-node-dragging {");

    expect(draggingBlock).toContain("transition: none;");
    expect(draggingBlock).toContain("z-index:");
  });


  it("keeps scene panel styles anchored to the root scene shell", () => {
    expect(css).toContain(".scene > .scene-content {");
    expect(css).not.toContain(".scene-content,\n.scene-media {");
    expect(css).not.toContain(".scene-content,\n.scene-accent,\n.scene-media {");
  });

  it("carries no scene-kind styles after the prune", () => {
    for (const stale of [
      ".scene-media",
      ".scene-data",
      ".scene-custom",
      ".scene-annotation",
      ".data-viz",
      ".annotation-",
      ".video-embed",
    ]) {
      expect(css).not.toContain(stale);
    }
  });

  it("fades the presentation controls when the shell goes idle", () => {
    const idleBlock = blockFor('.presentation-shell[data-idle="true"] .presentation-controls {');

    expect(idleBlock).toContain("opacity: 0;");
    expect(idleBlock).toContain("pointer-events: none;");

    const controlsBlock = blockFor(".presentation-controls {");

    expect(controlsBlock).toContain("transition: opacity");
  });
});
