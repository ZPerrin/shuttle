---
kind: plan
status: hardened
updated: 2026-07-08
---
# Chain Graph and Orphaning Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The route renders as a directed graph whose nodes are the slide cards (no numbered berths); dragging a card beyond a tether breaks it out of the chain (the remainder closes ranks), and framed orphans splice back in where dropped — per `docs/specs/2026-07-08-chain-graph-orphaning-design.md`.

**Architecture:** A pure geometry module `routeGraph.ts` (boundary-anchored edges, insertion index, tether math) feeds a new `RouteGraph` SVG overlay that replaces `RouteRibbon`/`routePath` (which are deleted). `CanvasPlane`'s drag preview gains modes — reorder / orphaning / inserting / free — chosen by tether distance and frame membership; `App` gains `orphanScene` and `insertScene` commits beside `applyRouteFrameOrder`. The commit tween carries over keyed by scene id; a deterministic Field-style burst marks cut/join.

**Tech Stack:** React 19, TypeScript, Vitest + Testing Library (jsdom, fake-rAF pattern), plain CSS + string contracts.

**Gate:** `npx tsc -b && npx vitest run` before every commit (168 green at plan start).

**Execution notes (orchestrator):** Tasks 1 and 2 are file-disjoint — fan out. Task 3 needs Task 1. Tasks 4–5 are orchestrator-serial (App/CanvasPlane/CSS/tests/deletions).

---

### Task 1: routeGraph geometry module

**Files:**
- Create: `src/canvas/routeGraph.ts`
- Test: `src/canvas/routeGraph.test.ts`

- [ ] **Step 1: Failing tests**

Create `src/canvas/routeGraph.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  CHAIN_TETHER_RADIUS,
  chainEdges,
  chainInsertionIndex,
  distanceToNearestCenter,
  graphBounds,
  rectBoundaryPoint,
  type ChainNode,
} from "./routeGraph";

function node(sceneId: string, x: number, y: number): ChainNode {
  return { sceneId, x, y, width: 960, height: 540 };
}

describe("rectBoundaryPoint", () => {
  it("exits through the side toward a horizontal target", () => {
    expect(rectBoundaryPoint(node("a", 0, 0), { x: 2000, y: 270 })).toEqual({ x: 960, y: 270 });
  });

  it("exits through the top or bottom toward a vertical target", () => {
    expect(rectBoundaryPoint(node("a", 0, 0), { x: 480, y: 2000 })).toEqual({ x: 480, y: 540 });
  });

  it("returns the center when the target sits on it", () => {
    expect(rectBoundaryPoint(node("a", 0, 0), { x: 480, y: 270 })).toEqual({ x: 480, y: 270 });
  });
});

describe("chainEdges", () => {
  it("links consecutive nodes boundary to boundary along the center line", () => {
    const edges = chainEdges({ nodes: [node("a", 0, 0), node("b", 1200, 120)] });

    expect(edges).toHaveLength(1);
    expect(edges[0]).toMatchObject({ fromSceneId: "a", toSceneId: "b" });
    // Centers (480,270)->(1680,390): dx 1200, dy 120; a exits its right edge.
    expect(edges[0].x1).toBe(960);
    expect(edges[0].y1).toBe(318);
    expect(edges[0].x2).toBe(1200);
    expect(edges[0].y2).toBe(342);
  });

  it("falls back to the center segment when rects overlap", () => {
    const edges = chainEdges({ nodes: [node("a", 0, 0), node("b", 100, 0)] });

    expect(edges[0].x1).toBe(480);
    expect(edges[0].x2).toBe(580);
  });

  it("builds one edge per consecutive pair, in order", () => {
    const edges = chainEdges({ nodes: [node("a", 0, 0), node("b", 1200, 0), node("c", 2400, 0)] });

    expect(edges.map((edge) => `${edge.fromSceneId}->${edge.toSceneId}`)).toEqual([
      "a->b",
      "b->c",
    ]);
  });
});

describe("chainInsertionIndex", () => {
  const centers = [
    { x: 480, y: 270 },
    { x: 1680, y: 390 },
    { x: 2880, y: 270 },
  ];

  it("splices before, between, and after by x order", () => {
    expect(chainInsertionIndex({ centers, position: { x: 0, y: 0 } })).toBe(0);
    expect(chainInsertionIndex({ centers, position: { x: 1000, y: 0 } })).toBe(1);
    expect(chainInsertionIndex({ centers, position: { x: 9000, y: 0 } })).toBe(3);
  });

  it("breaks x ties by y", () => {
    expect(chainInsertionIndex({ centers, position: { x: 1680, y: 100 } })).toBe(1);
    expect(chainInsertionIndex({ centers, position: { x: 1680, y: 500 } })).toBe(2);
  });
});

describe("distanceToNearestCenter", () => {
  it("measures to the nearest center and is Infinite for none", () => {
    expect(
      distanceToNearestCenter({
        centers: [{ x: 0, y: 0 }, { x: 100, y: 0 }],
        position: { x: 130, y: 40 },
      }),
    ).toBe(50);
    expect(distanceToNearestCenter({ centers: [], position: { x: 0, y: 0 } })).toBe(
      Number.POSITIVE_INFINITY,
    );
  });

  it("exports a tether a hair over the deck stride", () => {
    expect(CHAIN_TETHER_RADIUS).toBeGreaterThan(1200);
  });
});

describe("graphBounds", () => {
  it("wraps rects with a margin and is null for none", () => {
    expect(graphBounds([{ x: 0, y: 0, width: 960, height: 540 }], 100)).toEqual({
      x: -100,
      y: -100,
      width: 1160,
      height: 740,
    });
    expect(graphBounds([], 100)).toBeNull();
  });
});
```

- [ ] **Step 2: Run to verify FAIL** — `npx vitest run src/canvas/routeGraph.test.ts` (module not found).

- [ ] **Step 3: Implement**

Create `src/canvas/routeGraph.ts`:

```ts
import type { Point } from "./viewport";

export type ChainNode = {
  sceneId: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ChainEdge = {
  fromSceneId: string;
  toSceneId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type GraphBounds = Rect;

/**
 * Beyond this distance from every other routed card's center, a dragged card
 * is off the chain. A hair over the deck stride (1200) so dragging along the
 * row can never orphan by accident; breaking loose is a deliberate pull.
 */
export const CHAIN_TETHER_RADIUS = 1300;

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function centerOf(rect: Rect): Point {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

/** Fraction of the (dx, dy) segment at which the rect's boundary is crossed. */
function boundaryFraction(rect: Rect, dx: number, dy: number): number {
  const fx = dx !== 0 ? rect.width / 2 / Math.abs(dx) : Number.POSITIVE_INFINITY;
  const fy = dy !== 0 ? rect.height / 2 / Math.abs(dy) : Number.POSITIVE_INFINITY;

  return Math.min(fx, fy);
}

export function rectBoundaryPoint(rect: Rect, toward: Point): Point {
  const center = centerOf(rect);
  const dx = toward.x - center.x;
  const dy = toward.y - center.y;

  if (dx === 0 && dy === 0) {
    return center;
  }

  const fraction = Math.min(1, boundaryFraction(rect, dx, dy));

  return { x: round(center.x + dx * fraction), y: round(center.y + dy * fraction) };
}

export function chainEdges({ nodes }: { nodes: ChainNode[] }): ChainEdge[] {
  const edges: ChainEdge[] = [];

  for (let index = 0; index < nodes.length - 1; index += 1) {
    const from = nodes[index];
    const to = nodes[index + 1];
    const fromCenter = centerOf(from);
    const toCenter = centerOf(to);
    const dx = toCenter.x - fromCenter.x;
    const dy = toCenter.y - fromCenter.y;
    const fromFraction = boundaryFraction(from, dx, dy);
    const toFraction = boundaryFraction(to, dx, dy);
    // Overlapping rects leave no boundary gap: draw center to center.
    const overlapping = (dx === 0 && dy === 0) || fromFraction + toFraction >= 1;

    edges.push({
      fromSceneId: from.sceneId,
      toSceneId: to.sceneId,
      x1: round(overlapping ? fromCenter.x : fromCenter.x + dx * fromFraction),
      y1: round(overlapping ? fromCenter.y : fromCenter.y + dy * fromFraction),
      x2: round(overlapping ? toCenter.x : toCenter.x - dx * toFraction),
      y2: round(overlapping ? toCenter.y : toCenter.y - dy * toFraction),
    });
  }

  return edges;
}

export function chainInsertionIndex({
  centers,
  position,
}: {
  centers: Point[];
  position: Point;
}): number {
  return centers.filter(
    (center) => center.x < position.x || (center.x === position.x && center.y < position.y),
  ).length;
}

export function distanceToNearestCenter({
  centers,
  position,
}: {
  centers: Point[];
  position: Point;
}): number {
  if (centers.length === 0) {
    return Number.POSITIVE_INFINITY;
  }

  return Math.min(
    ...centers.map((center) => Math.hypot(center.x - position.x, center.y - position.y)),
  );
}

export function graphBounds(rects: Rect[], margin: number): GraphBounds | null {
  if (rects.length === 0) {
    return null;
  }

  const minX = Math.min(...rects.map((rect) => rect.x)) - margin;
  const minY = Math.min(...rects.map((rect) => rect.y)) - margin;
  const maxX = Math.max(...rects.map((rect) => rect.x + rect.width)) + margin;
  const maxY = Math.max(...rects.map((rect) => rect.y + rect.height)) + margin;

  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
```

- [ ] **Step 4: Run to verify PASS** — `npx vitest run src/canvas/routeGraph.test.ts`

- [ ] **Step 5: Gate and commit** (orchestrator, if fanned out)

```bash
npx tsc -b && npx vitest run
git add src/canvas/routeGraph.ts src/canvas/routeGraph.test.ts
git commit -m "feat: chain graph geometry with boundary anchors and tether math"
```

---

### Task 2: insertFrameInRoute and routeIndexAfterRemoval

**Files:**
- Modify: `src/workbench/canvasModel.ts` (after `removeFrameFromRoute`)
- Test: `src/workbench/canvasModel.test.ts` (append)

- [ ] **Step 1: Failing tests**

Append to `src/workbench/canvasModel.test.ts` (add `insertFrameInRoute`, `routeIndexAfterRemoval` to the canvasModel imports):

```ts
describe("insertFrameInRoute", () => {
  const route = ["a-frame-001", "b-frame-001"];

  it("splices at the ends and in the middle", () => {
    expect(insertFrameInRoute(route, "x-frame-001", 0)).toEqual([
      "x-frame-001",
      "a-frame-001",
      "b-frame-001",
    ]);
    expect(insertFrameInRoute(route, "x-frame-001", 1)).toEqual([
      "a-frame-001",
      "x-frame-001",
      "b-frame-001",
    ]);
    expect(insertFrameInRoute(route, "x-frame-001", 2)).toEqual([
      "a-frame-001",
      "b-frame-001",
      "x-frame-001",
    ]);
  });

  it("clamps out-of-range indices", () => {
    expect(insertFrameInRoute(route, "x-frame-001", -5)[0]).toBe("x-frame-001");
    expect(insertFrameInRoute(route, "x-frame-001", 99)[2]).toBe("x-frame-001");
  });

  it("returns the same array when the id is already routed", () => {
    expect(insertFrameInRoute(route, "a-frame-001", 1)).toBe(route);
  });
});

describe("routeIndexAfterRemoval", () => {
  it("keeps, shifts, or clamps the active index", () => {
    expect(routeIndexAfterRemoval(3, 1, 4)).toBe(1);
    expect(routeIndexAfterRemoval(0, 2, 4)).toBe(1);
    expect(routeIndexAfterRemoval(2, 2, 4)).toBe(2);
    expect(routeIndexAfterRemoval(3, 3, 3)).toBe(2);
    expect(routeIndexAfterRemoval(0, 0, 0)).toBe(0);
  });
});
```

- [ ] **Step 2: Run to verify FAIL** — `npx vitest run src/workbench/canvasModel.test.ts`

- [ ] **Step 3: Implement**

After `removeFrameFromRoute` in `src/workbench/canvasModel.ts`:

```ts
export function insertFrameInRoute(
  routeFrameIds: string[],
  frameId: string,
  index: number,
): string[] {
  if (routeFrameIds.includes(frameId)) {
    return routeFrameIds;
  }

  const clamped = Math.max(0, Math.min(index, routeFrameIds.length));

  return [...routeFrameIds.slice(0, clamped), frameId, ...routeFrameIds.slice(clamped)];
}

/**
 * Where the active route index lands after removing a stop: unaffected when
 * the removal was later, shifted when earlier, clamped to the next survivor
 * when the active stop itself was removed.
 */
export function routeIndexAfterRemoval(
  removedIndex: number,
  activeIndex: number,
  nextLength: number,
): number {
  if (removedIndex > activeIndex) {
    return activeIndex;
  }

  if (removedIndex < activeIndex) {
    return activeIndex - 1;
  }

  return Math.max(0, Math.min(activeIndex, nextLength - 1));
}
```

- [ ] **Step 4: Run to verify PASS**, then gate and commit (orchestrator, if fanned out)

```bash
npx tsc -b && npx vitest run
git add src/workbench/canvasModel.ts src/workbench/canvasModel.test.ts
git commit -m "feat: route insertion op and shared removal-index rule"
```

---

### Task 3: RouteGraph component

**Files:**
- Create: `src/canvas/RouteGraph.tsx`
- Test: `src/canvas/RouteGraph.test.tsx`

Read `src/canvas/RouteRibbon.tsx` and its test first: the tween effect, fake-rAF harness, and reduced-motion helper carry over almost verbatim (keyed by `sceneId` instead of `frameId`). No CSS here (Task 4).

- [ ] **Step 1: Failing tests**

Create `src/canvas/RouteGraph.test.tsx`:

```tsx
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RouteGraph } from "./RouteGraph";
import type { ChainNode } from "./routeGraph";

function node(sceneId: string, x: number, y: number): ChainNode {
  return { sceneId, x, y, width: 960, height: 540 };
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
    render(<RouteGraph nodes={chain} activeSceneId="b" scale={1} />);

    const ab = document.querySelector(edgeSelector("a", "b"));
    const bc = document.querySelector(edgeSelector("b", "c"));

    expect(ab).not.toBeNull();
    expect(bc).not.toBeNull();
    expect(ab?.getAttribute("marker-end")).toBe("url(#route-graph-arrow)");
    expect(ab?.getAttribute("data-edge-status")).toBe("visited");
    expect(bc?.getAttribute("data-edge-status")).toBe("current");
    expect(document.querySelectorAll(".route-graph-edge")).toHaveLength(2);
  });

  it("strains the dragged card's edges as tension rises", () => {
    render(<RouteGraph nodes={chain} scale={1} draggedSceneId="b" tension={0.5} />);

    const strained = document.querySelector(edgeSelector("a", "b"));

    expect(strained?.getAttribute("opacity")).toBe("0.6");
  });

  it("flags forming edges during an insertion preview and draws the ghost slot", () => {
    render(
      <RouteGraph
        nodes={chain}
        scale={1}
        formingSceneId="b"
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
```

(The `fireEvent`/`screen` imports may go unused — drop them if so.)

- [ ] **Step 2: Run to verify FAIL** — `npx vitest run src/canvas/RouteGraph.test.tsx`

- [ ] **Step 3: Implement**

Create `src/canvas/RouteGraph.tsx`:

```tsx
import { useEffect, useRef, useState } from "react";
import {
  chainEdges,
  graphBounds,
  type ChainNode,
} from "./routeGraph";

type GhostSlot = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type RouteGraphProps = {
  nodes: ChainNode[];
  scale: number;
  activeSceneId?: string;
  animateChanges?: boolean;
  draggedSceneId?: string;
  tension?: number;
  formingSceneId?: string;
  ghostSlot?: GhostSlot | null;
};

// Ink counter-scales against the camera, as the ribbon's did.
const STROKE_SCREEN_PX = 2.5;
const STROKE_MAX_CANVAS_PX = 12;
const GRAPH_MARGIN = 160;
// Matches the scene cards' --shuttle-motion-smooth glide.
const TWEEN_MS = 680;
const BURST_MS = 350;
const BURST_DOTS = 8;
const BURST_RADIUS_SCREEN_PX = 90;
const BURST_DOT_SCREEN_PX = 5;

function easeSmooth(t: number): number {
  return 1 - (1 - t) ** 3;
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
}

function sameSceneIds(first: ChainNode[], second: ChainNode[]): boolean {
  if (first.length !== second.length) {
    return false;
  }

  const ids = new Set(first.map((node) => node.sceneId));

  return second.every((node) => ids.has(node.sceneId));
}

/** Field-style deterministic jitter so burst layouts are stable and testable. */
function jitter(seed: number): number {
  const value = Math.sin(seed * 127.1 + 311.7) * 43_758.5453;

  return value - Math.floor(value) - 0.5;
}

function centerOf(node: ChainNode): { x: number; y: number } {
  return { x: node.x + node.width / 2, y: node.y + node.height / 2 };
}

type Burst = {
  x: number;
  y: number;
  progress: number;
};

export function RouteGraph({
  nodes,
  scale,
  activeSceneId,
  animateChanges = true,
  draggedSceneId,
  tension = 0,
  formingSceneId,
  ghostSlot = null,
}: RouteGraphProps) {
  const [displayNodes, setDisplayNodes] = useState(nodes);
  const displayRef = useRef(nodes);
  const frameRef = useRef<number | null>(null);
  const [burst, setBurst] = useState<Burst | null>(null);
  const burstFrameRef = useRef<number | null>(null);
  displayRef.current = displayNodes;

  useEffect(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }

    const previous = displayRef.current;
    const from = new Map(previous.map((node) => [node.sceneId, node]));
    const reduced = prefersReducedMotion();

    if (!sameSceneIds(previous, nodes)) {
      // A cut or a join: links change instantly, marked by a burst at the
      // changed card's center (severance and rejoining both read as events).
      setDisplayNodes(nodes);

      if (!reduced && previous.length > 0) {
        const previousIds = new Set(previous.map((node) => node.sceneId));
        const nextIds = new Set(nodes.map((node) => node.sceneId));
        const joined = nodes.find((node) => !previousIds.has(node.sceneId));
        const cut = previous.find((node) => !nextIds.has(node.sceneId));
        const at = joined ?? cut;

        if (at) {
          startBurst(centerOf(at));
        }
      }
      return;
    }

    const coordinatesChanged = nodes.some((node) => {
      const origin = from.get(node.sceneId);

      return !origin || origin.x !== node.x || origin.y !== node.y;
    });

    if (!animateChanges || reduced || !coordinatesChanged) {
      setDisplayNodes(nodes);
      return;
    }

    const startedAt = performance.now();

    function step(timestamp: number) {
      const progress = Math.min(1, (timestamp - startedAt) / TWEEN_MS);
      const eased = easeSmooth(progress);

      setDisplayNodes(
        nodes.map((node) => {
          const origin = from.get(node.sceneId) ?? node;

          return {
            ...node,
            x: origin.x + (node.x - origin.x) * eased,
            y: origin.y + (node.y - origin.y) * eased,
          };
        }),
      );

      if (progress < 1) {
        frameRef.current = requestAnimationFrame(step);
      } else {
        frameRef.current = null;
      }
    }

    frameRef.current = requestAnimationFrame(step);

    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
    // displayRef tracks state without retriggering; tween restarts on new targets.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, animateChanges]);

  function startBurst(point: { x: number; y: number }) {
    if (burstFrameRef.current !== null) {
      cancelAnimationFrame(burstFrameRef.current);
      burstFrameRef.current = null;
    }

    const startedAt = performance.now();

    setBurst({ x: point.x, y: point.y, progress: 0 });

    function step(timestamp: number) {
      const progress = Math.min(1, (timestamp - startedAt) / BURST_MS);

      if (progress >= 1) {
        setBurst(null);
        burstFrameRef.current = null;
        return;
      }

      setBurst({ x: point.x, y: point.y, progress });
      burstFrameRef.current = requestAnimationFrame(step);
    }

    burstFrameRef.current = requestAnimationFrame(step);
  }

  useEffect(() => {
    return () => {
      if (burstFrameRef.current !== null) {
        cancelAnimationFrame(burstFrameRef.current);
      }
    };
  }, []);

  if (nodes.length < 2) {
    return null;
  }

  const boundsRects: { x: number; y: number; width: number; height: number }[] = [
    ...displayNodes,
    ...(ghostSlot ? [ghostSlot] : []),
  ];
  const bounds = graphBounds(boundsRects, GRAPH_MARGIN);

  if (!bounds) {
    return null;
  }

  const strokeWidth = Math.min(STROKE_SCREEN_PX / scale, STROKE_MAX_CANVAS_PX);
  const edges = chainEdges({ nodes: displayNodes });
  const activeIndex = activeSceneId
    ? displayNodes.findIndex((node) => node.sceneId === activeSceneId)
    : -1;
  const burstRadius = Math.min(BURST_RADIUS_SCREEN_PX / scale, 320);
  const burstDotRadius = Math.min(BURST_DOT_SCREEN_PX / scale, 18);

  function edgeStatus(index: number): "visited" | "current" | "upcoming" {
    if (activeIndex === -1 || index > activeIndex) {
      return "upcoming";
    }

    return index === activeIndex ? "current" : "visited";
  }

  return (
    <svg
      className="route-graph"
      data-testid="route-graph"
      role="presentation"
      width={bounds.width}
      height={bounds.height}
      viewBox={`0 0 ${bounds.width} ${bounds.height}`}
      style={{ left: bounds.x, top: bounds.y }}
    >
      <defs>
        <marker
          id="route-graph-arrow"
          className="route-graph-arrow"
          markerUnits="strokeWidth"
          markerWidth={8}
          markerHeight={8}
          refX={7}
          refY={4}
          orient="auto"
        >
          <path d="M 0 0 L 8 4 L 0 8 Z" />
        </marker>
      </defs>
      {ghostSlot ? (
        <rect
          className="route-graph-ghost"
          x={ghostSlot.x - bounds.x}
          y={ghostSlot.y - bounds.y}
          width={ghostSlot.width}
          height={ghostSlot.height}
          rx={28}
          strokeWidth={strokeWidth}
        />
      ) : null}
      {edges.map((edge, index) => {
        const touchesDragged =
          draggedSceneId !== undefined &&
          (edge.fromSceneId === draggedSceneId || edge.toSceneId === draggedSceneId);
        const strain = touchesDragged ? Math.max(0, Math.min(1, tension)) : 0;
        const forming =
          formingSceneId !== undefined &&
          (edge.fromSceneId === formingSceneId || edge.toSceneId === formingSceneId);

        return (
          <path
            key={`${edge.fromSceneId}->${edge.toSceneId}`}
            className="route-graph-edge"
            data-edge-from={edge.fromSceneId}
            data-edge-to={edge.toSceneId}
            data-edge-status={edgeStatus(index)}
            data-edge-forming={forming ? "true" : undefined}
            d={`M ${edge.x1 - bounds.x} ${edge.y1 - bounds.y} L ${edge.x2 - bounds.x} ${edge.y2 - bounds.y}`}
            strokeWidth={strokeWidth}
            strokeDasharray={`${strokeWidth * 3} ${strokeWidth * 2.2 * (1 + strain * 2)}`}
            opacity={1 - strain * 0.8}
            markerEnd="url(#route-graph-arrow)"
          />
        );
      })}
      {burst ? (
        <g className="route-graph-burst">
          {Array.from({ length: BURST_DOTS }, (_, index) => {
            const angle = (index / BURST_DOTS) * Math.PI * 2 + jitter(index) * 0.8;
            const distance = easeSmooth(burst.progress) * burstRadius;

            return (
              <circle
                key={index}
                cx={burst.x - bounds.x + Math.cos(angle) * distance}
                cy={burst.y - bounds.y + Math.sin(angle) * distance}
                r={burstDotRadius * (1 - burst.progress * 0.6)}
                opacity={1 - burst.progress}
              />
            );
          })}
        </g>
      ) : null}
    </svg>
  );
}
```

Note on the burst test: `rerender` fires the membership-change effect which calls `startBurst` → the burst STATE is set synchronously (progress 0), so circles exist before any frame runs; `advance(0)`+`advance(200)` progresses it; the frame at ≥350ms clears it.

- [ ] **Step 4: Run to verify PASS**, then gate and commit

```bash
npx tsc -b && npx vitest run
git add src/canvas/RouteGraph.tsx src/canvas/RouteGraph.test.tsx
git commit -m "feat: directed chain graph overlay with tension, ghost, and burst"
```

---

### Task 4: Integration — preview modes, commits, orphan styling; delete the ribbon

**Files:**
- Modify: `src/canvas/CanvasPlane.tsx`, `src/App.tsx`, `src/renderers/SceneRenderer.tsx`, `src/renderers/DomSceneRenderer.tsx`, `src/styles/global.css`
- Delete: `src/canvas/RouteRibbon.tsx`, `src/canvas/RouteRibbon.test.tsx`, `src/canvas/routePath.ts`, `src/canvas/routePath.test.ts`
- Test: `src/App.test.tsx`, `src/styles/globalCss.test.ts`

Steps (single commit; RED first):

- [ ] **Step 1: Rewrite marker-based App tests to edge observables and add the new scenarios** (exact test code in the executor's working notes below — the key new tests):

```tsx
it("breaks a card loose beyond the tether and closes the chain behind it", () => {
  window.history.replaceState(
    null,
    "",
    "/?presentation=self-demo&scene=origin&frame=origin-frame-001&layout=free&x=0&y=0&scale=0.5",
  );
  render(<App deck={workbenchDeck} />);

  const readout = screen.getByTestId("canvas-state-readout");
  const mediaNode = screen.getByTestId("scene-node-media");

  // Grab media at canvas (3200, 180) and pull it far below the chain.
  fireEvent.pointerDown(mediaNode, { pointerId: 1, clientX: 1600, clientY: 90 });
  fireEvent.pointerMove(mediaNode, { pointerId: 1, clientX: 1600, clientY: 1210 });

  // Mid-drag preview: media's edges are gone, the chain has sealed (3 edges),
  // and custom previews media's old slot.
  expect(document.querySelector('[data-edge-to="media"]')).toBeNull();
  expect(document.querySelectorAll(".route-graph-edge")).toHaveLength(3);

  fireEvent.pointerUp(mediaNode, { pointerId: 1, clientX: 1600, clientY: 1210 });

  expect(readout).toHaveTextContent("Route1/4");
  expect(mediaNode).toHaveStyle({ transform: "translate3d(3180px, 2400px, 0)" });
  expect(mediaNode.className).toContain("scene-node-orphan");
  // custom closed ranks into media's vacated slot.
  expect(screen.getByTestId("scene-node-custom")).toHaveStyle({
    transform: "translate3d(3180px, 160px, 0)",
  });
  expect(document.querySelectorAll(".route-graph-edge")).toHaveLength(3);
});

it("splices a framed orphan back into the chain where it is dropped", () => {
  window.history.replaceState(
    null,
    "",
    "/?presentation=self-demo&scene=origin&frame=origin-frame-001&layout=free&x=0&y=0&scale=0.5",
  );
  render(<App deck={workbenchDeck} />);

  const readout = screen.getByTestId("canvas-state-readout");
  const mediaNode = screen.getByTestId("scene-node-media");

  // First orphan media (as above).
  fireEvent.pointerDown(mediaNode, { pointerId: 1, clientX: 1600, clientY: 90 });
  fireEvent.pointerMove(mediaNode, { pointerId: 1, clientX: 1600, clientY: 1210 });
  fireEvent.pointerUp(mediaNode, { pointerId: 1, clientX: 1600, clientY: 1210 });
  expect(readout).toHaveTextContent("Route1/4");

  // Now drag it back between origin and annotation: grab at its new home
  // (3180, 2400) -> canvas grab point (3200, 2420) = screen (1600, 1210).
  fireEvent.pointerDown(mediaNode, { pointerId: 2, clientX: 1600, clientY: 1210 });
  // Target: card origin at canvas (620, 160) -> pointer (640, 180) -> screen (320, 90).
  fireEvent.pointerMove(mediaNode, { pointerId: 2, clientX: 320, clientY: 90 });

  // Mid-drag: forming edges preview the splice.
  expect(document.querySelectorAll('[data-edge-forming="true"]').length).toBeGreaterThan(0);

  fireEvent.pointerUp(mediaNode, { pointerId: 2, clientX: 320, clientY: 90 });

  expect(readout).toHaveTextContent("Route1/5");
  // The chain bends through the drop point: media keeps it, nobody re-seats.
  expect(mediaNode).toHaveStyle({ transform: "translate3d(620px, 160px, 0)" });
  expect(mediaNode.className).not.toContain("scene-node-orphan");
  expect(screen.getByTestId("scene-node-annotation")).toHaveStyle({
    transform: "translate3d(1200px, 120px, 0)",
  });
  expect(document.querySelector('[data-edge-from="origin"][data-edge-to="media"]')).not.toBeNull();
  expect(
    document.querySelector('[data-edge-from="media"][data-edge-to="annotation"]'),
  ).not.toBeNull();
});
```

Re-target the existing marker assertions: chain order is read from
`.route-graph-edge` `data-edge-from`/`data-edge-to` pairs; the frameless
reposition test asserts the route still has 4 edges after a near-chain drop;
ghost-slot presence is asserted mid-reorder-drag in the main drag test.

- [ ] **Step 2: CSS contracts** — replace `.route-ribbon` contract selectors with `.route-graph` (pointer-events none; detail fade), add `@keyframes route-flow` presence, `.scene-node-orphan` dashed-border contract.

- [ ] **Step 3: Run to verify FAIL**, then wire:

**CanvasPlane**: replace ribbon usage with a `classifyDrag` + mode preview (full code in executor notes; the drop handler and preview memo share `classifyDrag(drag)` → `{ mode: "reorder" | "orphaning" | "inserting" | "free", order?, index?, tension }` computed from `distanceToNearestCenter` of the dragged card's center against the other routed cards' committed centers vs `CHAIN_TETHER_RADIUS`, and frame membership via `frames.some(f => f.sceneId === id)`).

**App**: add `orphanScene(sceneId, position)` (remove from route + prefix re-seat via existing `reseatScenesForOrder` with the shrunk order + position override + `routeIndexAfterRemoval` bookkeeping + active-frame handoff) and `insertScene(sceneId, index, position)` (`insertFrameInRoute` + position override, no re-seat); refactor `removeRouteStop` to use `routeIndexAfterRemoval`.

**Renderers**: pass `routedSceneIds`; `isOrphan = isFramed && !routed` → `scene-node-orphan` class.

**CSS**: `.route-graph` block (position absolute, overflow visible, pointer-events none, opacity transition + detail fade selector), `.route-graph-edge` (fill none, accent stroke, linecap round, `animation: route-flow 30s linear infinite`), `@keyframes route-flow`, status/forming tints, `.route-graph-arrow path` fill, `.route-graph-ghost` (accent fill 6%, dashed stroke), `.route-graph-burst circle` accent fill, `.scene-node-orphan .scene` dashed accent border, `.scene-node-dragging .scene` gains `transform: scale(1.02)`.

- [ ] **Step 4: Delete the ribbon** — `git rm` the four RouteRibbon/routePath files.

- [ ] **Step 5: Gate** `npx tsc -b && npx vitest run`, fix, commit:

```bash
git add -A
git commit -m "feat: chain graph with orphaning and splice-back on the map"
```

---

### Task 5: Language and roadmap

**Files:** `docs/canvas-language.md`, `docs/roadmap.md`

- Replace `Route Ribbon` with `Route Graph` (directed edges between slide nodes) and add `Orphan` (a framed scene outside the chain) and `Tether` (the break-loose radius); pilot actions gain `Break a Card Loose` and `Splice a Card In`, lose `Jump to Route Stop` (click-fit covers it).
- Rewrite the roadmap Now bullet for the graph + orphaning iteration.
- Gate and commit: `docs: the route is a directed graph with orphaning`.

---

## Verification (after all tasks)

1. Preview on 5189, `O` overview: edges card-to-card with arrowheads, no numbered dots; dash drift flows in route direction.
2. Drag "Field" along the chain: ghost slot shows the landing seat; siblings glide.
3. Pull "Field" straight down slowly: its edges strain (fade, dash gaps stretch), then snap at the tether — burst fires, chain seals behind it.
4. Drop it in open canvas: dashed orphan outline at rest; route counter /4.
5. Drag it back between two cards: forming edges preview the splice; drop → burst, chain bends through the drop point.
6. Palette "Remove stop from route": burst at the removed card, orphan outline appears.
7. Reduced motion: no drift, no burst, single-step commits.
8. Fresh-session console clean.
