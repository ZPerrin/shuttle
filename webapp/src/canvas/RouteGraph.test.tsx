import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RouteGraph } from "./RouteGraph";
import type { ChainNode } from "./chainGeometry";

function node(slideId: string, x: number, y: number): ChainNode {
  return { slideId, x, y, width: 960, height: 540 };
}

const chain = [node("a", 0, 0), node("b", 1200, 120), node("c", 2400, 0)];

function edgeSelector(from: string, to: string): string {
  return `[data-edge-from="${from}"][data-edge-to="${to}"]`;
}

describe("RouteGraph", () => {
  it("renders nothing for a one-node chain", () => {
    const { container } = render(<RouteGraph nodes={[chain[0]]} scale={1} />);

    expect(container.querySelector(".route-graph")).toBeNull();
  });

  it("draws a directed, statused edge per consecutive pair", () => {
    render(<RouteGraph nodes={chain} activeSlideId="b" scale={1} />);

    const ab = document.querySelector(edgeSelector("a", "b"));
    const bc = document.querySelector(edgeSelector("b", "c"));

    expect(ab).not.toBeNull();
    expect(bc).not.toBeNull();
    expect(ab).not.toHaveAttribute("marker-end");
    expect(ab?.getAttribute("data-edge-status")).toBe("past");
    expect(bc?.getAttribute("data-edge-status")).toBe("forward");
    expect(document.querySelectorAll(".route-graph-edge")).toHaveLength(2);
  });

  it("uses one forward status for both the next and later route edges", () => {
    const routeNodes = [
      node("a", 0, 0),
      node("b", 1000, 0),
      node("c", 2000, 0),
      node("d", 3000, 0),
    ];

    render(<RouteGraph nodes={routeNodes} activeSlideId="b" scale={1} />);

    const edgeStatus = (from: string, to: string) =>
      document
        .querySelector(edgeSelector(from, to))
        ?.getAttribute("data-edge-status");

    expect(edgeStatus("a", "b")).toBe("past");
    expect(edgeStatus("b", "c")).toBe("forward");
    expect(edgeStatus("c", "d")).toBe("forward");
    expect(document.querySelector('[data-edge-status="current"]')).toBeNull();
    expect(document.querySelector('[data-edge-status="upcoming"]')).toBeNull();
    expect(document.querySelector('[data-edge-status="visited"]')).toBeNull();
  });

  it("strains the dragged card's edges as tension rises", () => {
    render(<RouteGraph nodes={chain} scale={1} draggedSlideId="b" tension={0.5} />);

    const strained = document.querySelector(edgeSelector("a", "b"));

    expect(strained?.getAttribute("opacity")).toBe("0.6");
  });

  it("flags forming edges during an insertion preview and draws the ghost slot", () => {
    render(
      <RouteGraph
        nodes={chain}
        scale={1}
        formingSlideId="b"
        ghostSlot={{ x: 1200, y: 120, width: 960, height: 540 }}
      />,
    );

    expect(
      document.querySelector(edgeSelector("a", "b"))?.getAttribute("data-edge-forming"),
    ).toBe("true");
    expect(
      document.querySelector(edgeSelector("b", "c"))?.getAttribute("data-edge-forming"),
    ).toBe("true");
    expect(document.querySelector(".route-graph-ghost")).not.toBeNull();
  });
});

describe("RouteGraph motion", () => {
  let frameQueue: FrameRequestCallback[];
  let now: number;

  beforeEach(() => {
    frameQueue = [];
    now = 0;
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      frameQueue.push(callback);
      return frameQueue.length;
    });
    vi.stubGlobal("cancelAnimationFrame", () => {});
    vi.spyOn(performance, "now").mockImplementation(() => now);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function advance(ms: number) {
    now += ms;
    const callbacks = frameQueue.splice(0);
    act(() => callbacks.forEach((callback) => callback(now)));
  }

  it("tweens edges with the gliding cards on a same-membership commit", () => {
    const { rerender } = render(<RouteGraph nodes={chain} scale={1} />);

    // a and b swap seats.
    rerender(
      <RouteGraph
        nodes={[node("b", 0, 0), node("a", 1200, 120), node("c", 2400, 0)]}
        scale={1}
      />,
    );
    advance(0);
    advance(340);

    const midEdge = document.querySelector(".route-graph-edge");
    const d = midEdge?.getAttribute("d") ?? "";
    const startX = Number.parseFloat(d.split(" ")[1]);

    expect(startX).toBeGreaterThan(0);

    advance(680);
    expect(document.querySelector(edgeSelector("b", "a"))).not.toBeNull();
  });

  it("keeps edge pairing on the new route order even when rAF stalls (never flushed)", () => {
    const initial = [node("a", 0, 0), node("b", 1280, 0), node("c", 2560, 0)];
    const { rerender } = render(<RouteGraph nodes={initial} scale={1} />);

    // Route reorder after reseating: b and a swap seats, c stays put.
    rerender(
      <RouteGraph
        nodes={[node("b", 0, 0), node("a", 1280, 0), node("c", 2560, 0)]}
        scale={1}
      />,
    );

    // rAF callbacks were queued (frameQueue is non-empty) but deliberately
    // never flushed here, simulating a stalled tween (hidden/occluded window).
    expect(document.querySelector(edgeSelector("b", "a"))).not.toBeNull();
    expect(document.querySelector(edgeSelector("a", "c"))).not.toBeNull();
    expect(document.querySelector(edgeSelector("a", "b"))).toBeNull();
    expect(document.querySelector(edgeSelector("b", "c"))).toBeNull();
  });

  it("updates edge geometry immediately when the document is hidden, without waiting for rAF", () => {
    const visibilitySpy = vi
      .spyOn(document, "visibilityState", "get")
      .mockReturnValue("hidden");

    const movedChain = [node("a", 0, 0), node("b", 1280, 0), node("c", 2560, 0)];
    const { rerender } = render(<RouteGraph nodes={chain} scale={1} />);

    // Same membership, coordinates change (b moves from x=1200 to x=1280).
    rerender(<RouteGraph nodes={movedChain} scale={1} />);

    // A hidden document must skip the tween entirely: no rAF scheduled.
    expect(frameQueue).toHaveLength(0);

    const ab = document.querySelector(edgeSelector("a", "b"));
    const d = ab?.getAttribute("d") ?? "";

    // A fresh mount at the moved coordinates paints instantly (no prior
    // state to tween from), so its geometry is ground truth for "already at
    // the new position." The hidden-document path must match it exactly,
    // proving it snapped straight there instead of leaving a stale tween.
    const { container: freshContainer } = render(<RouteGraph nodes={movedChain} scale={1} />);
    const freshD = freshContainer.querySelector(edgeSelector("a", "b"))?.getAttribute("d") ?? "";

    expect(d).toBe(freshD);
    expect(d).not.toBe("");

    visibilitySpy.mockRestore();
  });

  it("bursts on chain membership change, once, then cleans up", () => {
    const { rerender } = render(<RouteGraph nodes={chain} scale={1} />);

    rerender(<RouteGraph nodes={[chain[0], chain[2]]} scale={1} />);
    advance(0);

    expect(document.querySelectorAll(".route-graph-burst circle").length).toBeGreaterThan(0);

    advance(200);
    advance(400);
    expect(document.querySelectorAll(".route-graph-burst circle")).toHaveLength(0);
  });

  it("does not burst under reduced motion", () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          matches: query.includes("prefers-reduced-motion"),
          media: query,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        }) as unknown as MediaQueryList,
    );
    const { rerender } = render(<RouteGraph nodes={chain} scale={1} />);

    rerender(<RouteGraph nodes={[chain[0], chain[2]]} scale={1} />);

    expect(frameQueue).toHaveLength(0);
    expect(document.querySelectorAll(".route-graph-burst circle")).toHaveLength(0);
  });
});
