---
kind: plan
status: hardened
updated: 2026-07-08
---
# Route Ribbon and Presenter Rail Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the route visible (a canvas ribbon through the route's frames with numbered stop markers) and drivable (a docked presenter rail with jump, reorder, and remove controls), per `docs/specs/2026-07-08-route-ribbon-presenter-rail-design.md`.

**Architecture:** Pure route-order operations join `appendFrameToRoute` in `src/workbench/canvasModel.ts`; a new pure-geometry module `src/canvas/routePath.ts` turns frames + route ids into waypoints, a smooth SVG path, and bounds. Two new components consume them: `RouteRibbon` (SVG overlay inside `.canvas-plane`, counter-scaled so it reads as constant-width map ink) and `PresenterRail` (docked chip strip). `App.tsx` keeps owning route state and wires new palette commands plus `[` / `]` keys.

**Tech Stack:** React 19, TypeScript, Vitest + Testing Library (jsdom), plain CSS in `src/styles/global.css` with string-contract tests.

**Gate for every task:** run scoped tests during the loop; before each commit run the full gate from the worktree root:

```bash
npx tsc -b && npx vitest run
```

Expected: tsc silent, all suites pass (122 tests before this plan; the count grows per task). Never gate on vitest alone — this repo's TS project references can pass vitest while `tsc -b` fails.

**Execution notes for the orchestrator (not part of any task):**

- Tasks 1 and 2 are the shared surface other tasks import from — do them first, serially.
- Tasks 3, 4, and 5 are file-disjoint and safe to fan out in parallel (files-only protocol: agents write only their listed files, run only their scoped vitest command, never `git add`/`commit`/`tsc -b`; the orchestrator runs the full gate and commits serially).
- Tasks 6 and 7 integrate shared files (`App.tsx`, `global.css`, docs) — orchestrator-serial.

---

### Task 1: Route-order operations in canvasModel

**Files:**
- Modify: `src/workbench/canvasModel.ts` (beside `appendFrameToRoute`, around line 332)
- Test: `src/workbench/canvasModel.test.ts` (append a new `describe` block)

- [ ] **Step 1: Write the failing tests**

Append to `src/workbench/canvasModel.test.ts` (import `moveFrameInRoute`, `removeFrameFromRoute` alongside the existing canvasModel imports at the top of the file):

```ts
describe("route order operations", () => {
  const route = ["a-frame-001", "b-frame-001", "c-frame-001"];

  it("moves a stop later by swapping with its next neighbor", () => {
    expect(moveFrameInRoute(route, "a-frame-001", 1)).toEqual([
      "b-frame-001",
      "a-frame-001",
      "c-frame-001",
    ]);
  });

  it("moves a stop earlier by swapping with its previous neighbor", () => {
    expect(moveFrameInRoute(route, "c-frame-001", -1)).toEqual([
      "a-frame-001",
      "c-frame-001",
      "b-frame-001",
    ]);
  });

  it("returns the same array when a move would leave the route bounds", () => {
    expect(moveFrameInRoute(route, "a-frame-001", -1)).toBe(route);
    expect(moveFrameInRoute(route, "c-frame-001", 1)).toBe(route);
  });

  it("returns the same array when the moved id is not in the route", () => {
    expect(moveFrameInRoute(route, "ghost", 1)).toBe(route);
  });

  it("removes a stop from the route", () => {
    expect(removeFrameFromRoute(route, "b-frame-001")).toEqual([
      "a-frame-001",
      "c-frame-001",
    ]);
  });

  it("returns the same array when the removed id is not in the route", () => {
    expect(removeFrameFromRoute(route, "ghost")).toBe(route);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/workbench/canvasModel.test.ts`
Expected: FAIL — `moveFrameInRoute is not a function` (or missing export).

- [ ] **Step 3: Write the implementation**

In `src/workbench/canvasModel.ts`, directly after `appendFrameToRoute`:

```ts
export function moveFrameInRoute(
  routeFrameIds: string[],
  frameId: string,
  direction: -1 | 1,
): string[] {
  const index = routeFrameIds.indexOf(frameId);
  const nextIndex = index + direction;

  if (index === -1 || nextIndex < 0 || nextIndex >= routeFrameIds.length) {
    return routeFrameIds;
  }

  const next = [...routeFrameIds];
  next[index] = next[nextIndex];
  next[nextIndex] = frameId;

  return next;
}

export function removeFrameFromRoute(routeFrameIds: string[], frameId: string): string[] {
  if (!routeFrameIds.includes(frameId)) {
    return routeFrameIds;
  }

  return routeFrameIds.filter((id) => id !== frameId);
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/workbench/canvasModel.test.ts`
Expected: PASS.

- [ ] **Step 5: Full gate and commit**

```bash
npx tsc -b && npx vitest run
git add src/workbench/canvasModel.ts src/workbench/canvasModel.test.ts
git commit -m "feat: pure move/remove operations for route order"
```

---

### Task 2: routePath geometry module

**Files:**
- Create: `src/canvas/routePath.ts`
- Test: `src/canvas/routePath.test.ts`

Waypoints berth **below** each stop's scene (`scene.y + scene.height + 56` at the target's x) so markers sit in open canvas instead of occluding scene content; the path is drawn under the scene cards, so long crossings disappear beneath cards and emerge between them.

- [ ] **Step 1: Write the failing tests**

Create `src/canvas/routePath.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import type { CameraFrame } from "../workbench/canvasModel";
import type { SceneDefinition } from "../scenes/types";
import { routeBounds, routePathD, routeWaypoints } from "./routePath";

function makeScene(id: string, x: number, y: number): SceneDefinition {
  return {
    id,
    kind: "title",
    x,
    y,
    width: 960,
    height: 540,
    title: `${id} scene`,
  };
}

function makeFrame(sceneId: string, x: number, y: number): CameraFrame {
  return {
    id: `${sceneId}-frame-001`,
    sceneId,
    label: `${sceneId} frame 001`,
    target: { id: `${sceneId}-frame-001`, x, y, scale: 1 },
  };
}

const scenes = [makeScene("a", 0, 0), makeScene("b", 1200, 120), makeScene("c", 2400, 0)];
const frames = [makeFrame("a", 480, 270), makeFrame("b", 1680, 390), makeFrame("c", 2880, 270)];

describe("routeWaypoints", () => {
  it("orders waypoints by the route and berths them below each scene", () => {
    const waypoints = routeWaypoints({
      frames,
      routeFrameIds: ["b-frame-001", "a-frame-001"],
      scenes,
    });

    expect(waypoints).toEqual([
      { frameId: "b-frame-001", label: "b frame 001", x: 1680, y: 120 + 540 + 56 },
      { frameId: "a-frame-001", label: "a frame 001", x: 480, y: 0 + 540 + 56 },
    ]);
  });

  it("skips route ids that have no frame", () => {
    const waypoints = routeWaypoints({
      frames,
      routeFrameIds: ["ghost", "a-frame-001"],
      scenes,
    });

    expect(waypoints.map((waypoint) => waypoint.frameId)).toEqual(["a-frame-001"]);
  });

  it("falls back to the frame target when the scene is unknown", () => {
    const waypoints = routeWaypoints({
      frames,
      routeFrameIds: ["a-frame-001"],
      scenes: [],
    });

    expect(waypoints[0]).toMatchObject({ x: 480, y: 270 });
  });
});

describe("routePathD", () => {
  it("returns an empty path for fewer than two points", () => {
    expect(routePathD([])).toBe("");
    expect(routePathD([{ x: 1, y: 2 }])).toBe("");
  });

  it("draws a straight segment for exactly two points", () => {
    expect(routePathD([{ x: 0, y: 0 }, { x: 100, y: 50 }])).toBe("M 0 0 L 100 50");
  });

  it("draws a smooth cubic path through three or more points", () => {
    const d = routePathD([
      { x: 0, y: 0 },
      { x: 100, y: 100 },
      { x: 200, y: 0 },
    ]);

    expect(d.startsWith("M 0 0")).toBe(true);
    expect(d.match(/C /g)).toHaveLength(2);
  });
});

describe("routeBounds", () => {
  it("returns null for no points", () => {
    expect(routeBounds([], 10)).toBeNull();
  });

  it("wraps the points with the given margin", () => {
    expect(routeBounds([{ x: 10, y: 20 }, { x: 110, y: 220 }], 40)).toEqual({
      x: -30,
      y: -20,
      width: 180,
      height: 280,
    });
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/canvas/routePath.test.ts`
Expected: FAIL — cannot resolve `./routePath`.

- [ ] **Step 3: Write the implementation**

Create `src/canvas/routePath.ts`:

```ts
import type { CameraFrame } from "../workbench/canvasModel";
import type { SceneDefinition } from "../scenes/types";
import type { Point } from "./viewport";

export type RouteWaypoint = {
  frameId: string;
  label: string;
  x: number;
  y: number;
};

type RouteWaypointsOptions = {
  frames: CameraFrame[];
  routeFrameIds: string[];
  scenes: SceneDefinition[];
};

type RouteBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

// Markers berth in the open canvas below each scene card, metro-map style,
// instead of occluding the scene content at its camera target.
const BERTH_DROP = 56;

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export function routeWaypoints({
  frames,
  routeFrameIds,
  scenes,
}: RouteWaypointsOptions): RouteWaypoint[] {
  const framesById = new Map(frames.map((frame) => [frame.id, frame]));
  const scenesById = new Map(scenes.map((scene) => [scene.id, scene]));

  return routeFrameIds.flatMap((frameId) => {
    const frame = framesById.get(frameId);

    if (!frame) {
      return [];
    }

    const scene = scenesById.get(frame.sceneId);

    return [
      {
        frameId,
        label: frame.label,
        x: frame.target.x,
        y: scene ? scene.y + scene.height + BERTH_DROP : frame.target.y,
      },
    ];
  });
}

export function routePathD(points: Point[]): string {
  if (points.length < 2) {
    return "";
  }

  const start = `M ${round(points[0].x)} ${round(points[0].y)}`;

  if (points.length === 2) {
    return `${start} L ${round(points[1].x)} ${round(points[1].y)}`;
  }

  // Catmull-Rom through every waypoint, emitted as cubic Béziers, so the
  // authored camera path reads as one gesture rather than a wire diagram.
  let d = start;

  for (let index = 0; index < points.length - 1; index += 1) {
    const before = points[Math.max(0, index - 1)];
    const from = points[index];
    const to = points[index + 1];
    const after = points[Math.min(points.length - 1, index + 2)];
    const control1 = { x: from.x + (to.x - before.x) / 6, y: from.y + (to.y - before.y) / 6 };
    const control2 = { x: to.x - (after.x - from.x) / 6, y: to.y - (after.y - from.y) / 6 };

    d += ` C ${round(control1.x)} ${round(control1.y)}, ${round(control2.x)} ${round(control2.y)}, ${round(to.x)} ${round(to.y)}`;
  }

  return d;
}

export function routeBounds(points: Point[], margin: number): RouteBounds | null {
  if (points.length === 0) {
    return null;
  }

  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const minX = Math.min(...xs) - margin;
  const minY = Math.min(...ys) - margin;

  return {
    x: minX,
    y: minY,
    width: Math.max(...xs) + margin - minX,
    height: Math.max(...ys) + margin - minY,
  };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/canvas/routePath.test.ts`
Expected: PASS.

- [ ] **Step 5: Full gate and commit**

```bash
npx tsc -b && npx vitest run
git add src/canvas/routePath.ts src/canvas/routePath.test.ts
git commit -m "feat: route waypoint, path, and bounds geometry"
```

---

### Task 3: RouteRibbon component

**Files:**
- Create: `src/canvas/RouteRibbon.tsx`
- Test: `src/canvas/RouteRibbon.test.tsx`

No CSS in this task — visual styling and its contract tests land in Task 6. The component carries all semantics (roles, labels, data attributes) and the counter-scaled geometry.

- [ ] **Step 1: Write the failing tests**

Create `src/canvas/RouteRibbon.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RouteRibbon } from "./RouteRibbon";
import type { RouteWaypoint } from "./routePath";

const waypoints: RouteWaypoint[] = [
  { frameId: "a-frame-001", label: "a frame 001", x: 480, y: 596 },
  { frameId: "b-frame-001", label: "b frame 001", x: 1680, y: 716 },
  { frameId: "c-frame-001", label: "c frame 001", x: 2880, y: 596 },
];

describe("RouteRibbon", () => {
  it("renders nothing for an empty route", () => {
    const { container } = render(<RouteRibbon waypoints={[]} activeIndex={0} scale={1} />);

    expect(container.querySelector(".route-ribbon")).toBeNull();
  });

  it("renders a numbered, statused marker per stop and a smooth path", () => {
    render(<RouteRibbon waypoints={waypoints} activeIndex={1} scale={1} />);

    const markers = screen.getAllByRole("button");
    expect(markers).toHaveLength(3);
    expect(markers[0]).toHaveAccessibleName("Route stop 1: a frame 001");
    expect(markers[0]).toHaveAttribute("data-route-stop-status", "visited");
    expect(markers[1]).toHaveAttribute("data-route-stop-status", "current");
    expect(markers[1]).toHaveAttribute("aria-current", "step");
    expect(markers[2]).toHaveAttribute("data-route-stop-status", "upcoming");
    expect(markers[0]).toHaveTextContent("1");
    expect(markers[2]).toHaveTextContent("3");

    const path = document.querySelector(".route-ribbon-path");
    expect(path?.getAttribute("d")).toMatch(/^M /);
    expect(path?.getAttribute("d")).toContain("C ");
  });

  it("skips the path but keeps the marker for a single-stop route", () => {
    render(<RouteRibbon waypoints={[waypoints[0]]} activeIndex={0} scale={1} />);

    expect(document.querySelector(".route-ribbon-path")).toBeNull();
    expect(screen.getByRole("button")).toHaveAccessibleName("Route stop 1: a frame 001");
  });

  it("counter-scales stroke and marker size against the camera zoom", () => {
    render(<RouteRibbon waypoints={waypoints} activeIndex={0} scale={0.5} />);

    const circle = document.querySelector(".route-ribbon-marker circle");
    expect(circle?.getAttribute("r")).toBe("28");
    expect(document.querySelector(".route-ribbon-path")?.getAttribute("stroke-width")).toBe("5");
  });

  it("caps marker growth at far zoom-out so markers stay dots, not blobs", () => {
    render(<RouteRibbon waypoints={waypoints} activeIndex={0} scale={0.1} />);

    expect(document.querySelector(".route-ribbon-marker circle")?.getAttribute("r")).toBe("44");
  });

  it("reports marker activation by frame id for click and keyboard", () => {
    const onWaypointClick = vi.fn();
    render(
      <RouteRibbon
        waypoints={waypoints}
        activeIndex={0}
        scale={1}
        onWaypointClick={onWaypointClick}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Route stop 2: b frame 001" }));
    expect(onWaypointClick).toHaveBeenCalledWith("b-frame-001");

    fireEvent.keyDown(screen.getByRole("button", { name: "Route stop 3: c frame 001" }), {
      key: "Enter",
    });
    expect(onWaypointClick).toHaveBeenCalledWith("c-frame-001");
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/canvas/RouteRibbon.test.tsx`
Expected: FAIL — cannot resolve `./RouteRibbon`.

- [ ] **Step 3: Write the implementation**

Create `src/canvas/RouteRibbon.tsx`:

```tsx
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { routeBounds, routePathD, type RouteWaypoint } from "./routePath";

type RouteRibbonProps = {
  waypoints: RouteWaypoint[];
  activeIndex: number;
  scale: number;
  onWaypointClick?: (frameId: string) => void;
};

// Ink counter-scales against the camera so the ribbon reads as constant-width
// map ink at any zoom; caps keep far zoom-out from turning markers into blobs.
const STROKE_SCREEN_PX = 2.5;
const STROKE_MAX_CANVAS_PX = 12;
const MARKER_SCREEN_PX = 14;
const MARKER_MAX_CANVAS_PX = 44;
const NUMBER_SCREEN_PX = 11;
const NUMBER_MAX_CANVAS_PX = 34;
const RIBBON_MARGIN = 120;

function stopStatus(index: number, activeIndex: number): "visited" | "current" | "upcoming" {
  if (index < activeIndex) {
    return "visited";
  }

  return index === activeIndex ? "current" : "upcoming";
}

export function RouteRibbon({ waypoints, activeIndex, scale, onWaypointClick }: RouteRibbonProps) {
  const bounds = routeBounds(waypoints, RIBBON_MARGIN);

  if (!bounds) {
    return null;
  }

  const strokeWidth = Math.min(STROKE_SCREEN_PX / scale, STROKE_MAX_CANVAS_PX);
  const markerRadius = Math.min(MARKER_SCREEN_PX / scale, MARKER_MAX_CANVAS_PX);
  const numberSize = Math.min(NUMBER_SCREEN_PX / scale, NUMBER_MAX_CANVAS_PX);
  const localPoints = waypoints.map((waypoint) => ({
    x: waypoint.x - bounds.x,
    y: waypoint.y - bounds.y,
  }));
  const pathD = routePathD(localPoints);

  function activate(frameId: string) {
    onWaypointClick?.(frameId);
  }

  function handleMarkerKeyDown(event: ReactKeyboardEvent<SVGGElement>, frameId: string) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      activate(frameId);
    }
  }

  return (
    <svg
      className="route-ribbon"
      data-testid="route-ribbon"
      role="group"
      aria-label="Route ribbon"
      width={bounds.width}
      height={bounds.height}
      viewBox={`0 0 ${bounds.width} ${bounds.height}`}
      style={{ left: bounds.x, top: bounds.y }}
    >
      {pathD ? (
        <path
          className="route-ribbon-path"
          d={pathD}
          strokeWidth={strokeWidth}
          strokeDasharray={`${strokeWidth * 3} ${strokeWidth * 2.2}`}
        />
      ) : null}
      {waypoints.map((waypoint, index) => {
        const status = stopStatus(index, activeIndex);
        const local = localPoints[index];

        return (
          <g
            key={waypoint.frameId}
            className="route-ribbon-marker"
            data-route-stop-status={status}
            transform={`translate(${local.x} ${local.y})`}
            role="button"
            tabIndex={0}
            aria-label={`Route stop ${index + 1}: ${waypoint.label}`}
            aria-current={status === "current" ? "step" : undefined}
            onClick={() => activate(waypoint.frameId)}
            onKeyDown={(event) => handleMarkerKeyDown(event, waypoint.frameId)}
          >
            <circle r={markerRadius} strokeWidth={strokeWidth} />
            <text fontSize={numberSize} dy={numberSize * 0.36} textAnchor="middle">
              {index + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/canvas/RouteRibbon.test.tsx`
Expected: PASS.

- [ ] **Step 5: Full gate and commit** (orchestrator, if this task ran in a fan-out)

```bash
npx tsc -b && npx vitest run
git add src/canvas/RouteRibbon.tsx src/canvas/RouteRibbon.test.tsx
git commit -m "feat: route ribbon SVG overlay with counter-scaled stop markers"
```

---

### Task 4: PresenterRail component

**Files:**
- Create: `src/app/PresenterRail.tsx`
- Test: `src/app/PresenterRail.test.tsx`

No CSS in this task — Task 6 styles it. Structure and semantics only.

- [ ] **Step 1: Write the failing tests**

Create `src/app/PresenterRail.test.tsx`:

```tsx
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PresenterRail, type PresenterRailStop } from "./PresenterRail";

const stops: PresenterRailStop[] = [
  { frameId: "a-frame-001", label: "Opening thesis" },
  { frameId: "b-frame-001", label: "Compounding" },
  { frameId: "c-frame-001", label: "Field" },
];

function renderRail(overrides: Partial<Parameters<typeof PresenterRail>[0]> = {}) {
  const props = {
    stops,
    activeIndex: 1,
    isVisible: true,
    onSelect: vi.fn(),
    onMove: vi.fn(),
    onRemove: vi.fn(),
    ...overrides,
  };

  render(<PresenterRail {...props} />);

  return props;
}

describe("PresenterRail", () => {
  it("renders numbered stops in route order with the active stop marked", () => {
    renderRail();

    const rail = screen.getByRole("navigation", { name: "Presenter rail" });
    const chips = within(rail).getAllByRole("button", { name: /^Go to route stop/ });

    expect(chips.map((chip) => chip.getAttribute("aria-label"))).toEqual([
      "Go to route stop 1: Opening thesis",
      "Go to route stop 2: Compounding",
      "Go to route stop 3: Field",
    ]);
    expect(chips[1]).toHaveAttribute("aria-current", "step");
    expect(chips[0]).not.toHaveAttribute("aria-current");
  });

  it("selects a stop by index", () => {
    const { onSelect } = renderRail();

    fireEvent.click(screen.getByRole("button", { name: "Go to route stop 3: Field" }));

    expect(onSelect).toHaveBeenCalledWith(2);
  });

  it("moves and removes stops by frame id", () => {
    const { onMove, onRemove } = renderRail();

    fireEvent.click(screen.getByRole("button", { name: "Move route stop 2 earlier" }));
    expect(onMove).toHaveBeenCalledWith("b-frame-001", -1);

    fireEvent.click(screen.getByRole("button", { name: "Move route stop 2 later" }));
    expect(onMove).toHaveBeenCalledWith("b-frame-001", 1);

    fireEvent.click(screen.getByRole("button", { name: "Remove route stop 1 from route" }));
    expect(onRemove).toHaveBeenCalledWith("a-frame-001");
  });

  it("disables moves that would leave the route bounds", () => {
    renderRail();

    expect(screen.getByRole("button", { name: "Move route stop 1 earlier" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move route stop 3 later" })).toBeDisabled();
  });

  it("renders nothing when hidden or empty", () => {
    const { container } = render(
      <PresenterRail
        stops={stops}
        activeIndex={0}
        isVisible={false}
        onSelect={vi.fn()}
        onMove={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    expect(container).toBeEmptyDOMElement();

    const { container: emptyContainer } = render(
      <PresenterRail
        stops={[]}
        activeIndex={0}
        isVisible
        onSelect={vi.fn()}
        onMove={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    expect(emptyContainer).toBeEmptyDOMElement();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/app/PresenterRail.test.tsx`
Expected: FAIL — cannot resolve `./PresenterRail`.

- [ ] **Step 3: Write the implementation**

Create `src/app/PresenterRail.tsx`:

```tsx
export type PresenterRailStop = {
  frameId: string;
  label: string;
};

type PresenterRailProps = {
  stops: PresenterRailStop[];
  activeIndex: number;
  isVisible: boolean;
  onSelect: (index: number) => void;
  onMove: (frameId: string, direction: -1 | 1) => void;
  onRemove: (frameId: string) => void;
};

export function PresenterRail({
  stops,
  activeIndex,
  isVisible,
  onSelect,
  onMove,
  onRemove,
}: PresenterRailProps) {
  if (!isVisible || stops.length === 0) {
    return null;
  }

  return (
    <nav className="presenter-rail" aria-label="Presenter rail" data-testid="presenter-rail">
      <ol className="presenter-rail-stops">
        {stops.map((stop, index) => {
          const stopNumber = index + 1;
          const isActive = index === activeIndex;

          return (
            <li
              key={stop.frameId}
              className={`presenter-rail-stop${isActive ? " presenter-rail-stop-active" : ""}`}
            >
              <button
                type="button"
                className="presenter-rail-chip"
                aria-label={`Go to route stop ${stopNumber}: ${stop.label}`}
                aria-current={isActive ? "step" : undefined}
                onClick={() => onSelect(index)}
              >
                <span className="presenter-rail-number">{stopNumber}</span>
                <span className="presenter-rail-label">{stop.label}</span>
              </button>
              <span className="presenter-rail-tools">
                <button
                  type="button"
                  className="presenter-rail-tool"
                  aria-label={`Move route stop ${stopNumber} earlier`}
                  disabled={index === 0}
                  onClick={() => onMove(stop.frameId, -1)}
                >
                  ‹
                </button>
                <button
                  type="button"
                  className="presenter-rail-tool"
                  aria-label={`Move route stop ${stopNumber} later`}
                  disabled={index === stops.length - 1}
                  onClick={() => onMove(stop.frameId, 1)}
                >
                  ›
                </button>
                <button
                  type="button"
                  className="presenter-rail-tool"
                  aria-label={`Remove route stop ${stopNumber} from route`}
                  onClick={() => onRemove(stop.frameId)}
                >
                  ×
                </button>
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/app/PresenterRail.test.tsx`
Expected: PASS.

- [ ] **Step 5: Full gate and commit** (orchestrator, if this task ran in a fan-out)

```bash
npx tsc -b && npx vitest run
git add src/app/PresenterRail.tsx src/app/PresenterRail.test.tsx
git commit -m "feat: presenter rail with jump, reorder, and remove controls"
```

---

### Task 5: Route-editing commands and keys

**Files:**
- Modify: `src/app/commands.ts`
- Modify: `src/app/keymap.ts` (the plain-key `switch`, after the `"r"/"R"` case)
- Test: `src/app/commands.test.ts`, `src/app/keymap.test.ts` (append cases)

- [ ] **Step 1: Write the failing tests**

`src/app/commands.test.ts` asserts the **entire catalog** twice (an id-order `toEqual` and a full-entry `toEqual`). Adding commands is a breaking change to those tests by design — update them in this RED step to expect the three new entries inserted **directly after `route.append.current`** in both lists:

In the id-order assertion, after `"route.append.current",`:

```ts
      "route.move.earlier",
      "route.move.later",
      "route.remove.current",
```

In the full-catalog assertion, after the `route.append.current` entry:

```ts
      { id: "route.move.earlier", label: "Move route stop earlier", shortcut: "[" },
      { id: "route.move.later", label: "Move route stop later", shortcut: "]" },
      { id: "route.remove.current", label: "Remove stop from route", shortcut: "—" },
```

Append to `src/app/keymap.test.ts`, using the file's local `keyboardEvent` helper (it builds partial `KeyboardEvent` objects — do not use `new KeyboardEvent`):

```ts
it("maps the bracket keys to route reordering", () => {
  expect(commandForKeyboardEvent(keyboardEvent({ key: "[" }))).toBe("route.move.earlier");
  expect(commandForKeyboardEvent(keyboardEvent({ key: "]" }))).toBe("route.move.later");
});

it("ignores bracket keys held with a modifier", () => {
  expect(commandForKeyboardEvent(keyboardEvent({ key: "[", metaKey: true }))).toBeNull();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/app/commands.test.ts src/app/keymap.test.ts`
Expected: FAIL — unknown command ids / null mappings.

- [ ] **Step 3: Write the implementation**

In `src/app/commands.ts`, extend the union after `"route.append.current"`:

```ts
  | "route.move.earlier"
  | "route.move.later"
  | "route.remove.current"
```

and the catalog after the `route.append.current` entry:

```ts
  { id: "route.move.earlier", label: "Move route stop earlier", shortcut: "[" },
  { id: "route.move.later", label: "Move route stop later", shortcut: "]" },
  { id: "route.remove.current", label: "Remove stop from route", shortcut: "—" },
```

In `src/app/keymap.ts`, add cases to the plain-key `switch` (after the `"r"/"R"` case):

```ts
    case "[":
      return "route.move.earlier";
    case "]":
      return "route.move.later";
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/app/commands.test.ts src/app/keymap.test.ts`
Expected: PASS.

- [ ] **Step 5: Full gate and commit** (orchestrator, if this task ran in a fan-out)

```bash
npx tsc -b && npx vitest run
git add src/app/commands.ts src/app/commands.test.ts src/app/keymap.ts src/app/keymap.test.ts
git commit -m "feat: route reorder and remove commands with bracket keys"
```

---

### Task 6: App wiring, CanvasPlane integration, and styling

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/canvas/CanvasPlane.tsx`
- Modify: `src/styles/global.css`
- Test: `src/App.test.tsx` (append cases), `src/styles/globalCss.test.ts` (append cases)

- [ ] **Step 1: Write the failing App integration tests**

Append inside the existing `describe` in `src/App.tsx`'s test file `src/App.test.tsx` (workbenchDeck route order is origin → annotation → data → media → custom; scene titles per the fixture):

```tsx
it("shows the deck route on the presenter rail and jumps on stop select", () => {
  render(<App deck={workbenchDeck} />);

  const rail = screen.getByRole("navigation", { name: "Presenter rail" });
  const chips = within(rail).getAllByRole("button", { name: /^Go to route stop/ });
  expect(chips).toHaveLength(5);
  expect(chips[0]).toHaveAttribute("aria-current", "step");

  fireEvent.click(
    within(rail).getByRole("button", { name: "Go to route stop 3: Data snapshots" }),
  );

  const readout = screen.getByTestId("canvas-state-readout");
  expect(readout).toHaveTextContent("Route3/5");
  expect(readout).toHaveTextContent("data-frame-001");
  expect(chips[2]).toHaveAttribute("aria-current", "step");
});

it("reorders the route with the bracket keys and rail controls", () => {
  render(<App deck={workbenchDeck} />);

  const readout = screen.getByTestId("canvas-state-readout");
  const rail = screen.getByRole("navigation", { name: "Presenter rail" });

  // The active stop (origin, index 0) moves later; the index follows it.
  fireEvent.keyDown(window, { key: "]" });

  expect(readout).toHaveTextContent("Route2/5");
  const movedLabels = within(rail)
    .getAllByRole("button", { name: /^Go to route stop/ })
    .map((chip) => chip.getAttribute("aria-label"));
  expect(movedLabels[0]).toBe("Go to route stop 1: Annotation callouts");
  expect(movedLabels[1]).toBe("Go to route stop 2: Infinite canvas workbench");

  // The rail's per-stop control moves it back.
  fireEvent.click(within(rail).getByRole("button", { name: "Move route stop 2 earlier" }));

  expect(readout).toHaveTextContent("Route1/5");
  const restoredLabels = within(rail)
    .getAllByRole("button", { name: /^Go to route stop/ })
    .map((chip) => chip.getAttribute("aria-label"));
  expect(restoredLabels[0]).toBe("Go to route stop 1: Infinite canvas workbench");
});

it("removes the active stop from the route via the palette without moving the camera", () => {
  render(<App deck={workbenchDeck} />);

  const readout = screen.getByTestId("canvas-state-readout");

  fireEvent.keyDown(window, { key: "ArrowRight" });
  expect(readout).toHaveTextContent("Route2/5");
  const canvasPlane = document.querySelector(".canvas-plane") as HTMLElement;
  const beforeTransform = canvasPlane.style.transform;

  fireEvent.keyDown(window, { key: "c" });
  fireEvent.change(screen.getByLabelText("Filter commands"), {
    target: { value: "remove stop" },
  });
  fireEvent.keyDown(screen.getByLabelText("Filter commands"), { key: "Enter" });

  // The index clamps to the next surviving stop; the camera stays put.
  expect(readout).toHaveTextContent("Route2/4");
  expect(canvasPlane.style.transform).toBe(beforeTransform);
  const rail = screen.getByRole("navigation", { name: "Presenter rail" });
  expect(
    within(rail).queryByRole("button", { name: /Annotation callouts/ }),
  ).not.toBeInTheDocument();
});

it("draws the route ribbon through the deck and hides it while stacked", () => {
  render(<App deck={workbenchDeck} />);

  const ribbon = screen.getByTestId("route-ribbon");
  const path = document.querySelector(".route-ribbon-path");
  expect(ribbon).toBeInTheDocument();
  expect(path?.getAttribute("d")).toMatch(/^M /);
  expect(path?.getAttribute("d")).toContain("C ");

  fireEvent.click(screen.getByRole("button", { name: "Route stop 3: Data Snapshots frame 001" }));
  expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("Route3/5");

  fireEvent.keyDown(window, { key: "s" });
  expect(screen.queryByTestId("route-ribbon")).not.toBeInTheDocument();
});

it("exposes the scale band so ribbon ink can fade at detail zoom", () => {
  render(<App deck={workbenchDeck} />);

  expect(screen.getByRole("main", { name: "Shuttle workbench" })).toHaveAttribute(
    "data-scale-band",
    "focus",
  );
});

it("hides the presenter rail with the chrome and while staged", () => {
  render(<App deck={workbenchDeck} />);

  expect(screen.getByTestId("presenter-rail")).toBeInTheDocument();

  fireEvent.keyDown(window, { key: "f" });
  expect(screen.queryByTestId("presenter-rail")).not.toBeInTheDocument();

  fireEvent.keyDown(window, { key: "f" });
  fireEvent.keyDown(window, { key: "\\" });
  expect(screen.queryByTestId("presenter-rail")).not.toBeInTheDocument();
});
```

Note on the marker name: `frameLabelForScene` title-cases the scene title, so scene `data`'s frame label is `Data Snapshots frame 001` and the marker's accessible name is `Route stop 3: Data Snapshots frame 001`. The stop number counts route position; the `frame 001` suffix is the frame's own numbering — they are unrelated.

- [ ] **Step 2: Write the failing CSS contract tests**

Append to `src/styles/globalCss.test.ts`:

```ts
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
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run src/App.test.tsx src/styles/globalCss.test.ts`
Expected: FAIL — no rail/ribbon in the DOM, no CSS blocks.

- [ ] **Step 4: Wire App.tsx**

All edits to `src/App.tsx`:

1. Imports — extend the `./workbench/canvasModel` import with `moveFrameInRoute` and `removeFrameFromRoute`; add:

```ts
import { PresenterRail } from "./app/PresenterRail";
import { routeWaypoints } from "./canvas/routePath";
```

2. Derived route data — after the `framedSceneIds` memo:

```ts
const scenesById = useMemo(() => {
  return new Map(scenes.map((scene) => [scene.id, scene]));
}, [scenes]);

const railStops = useMemo(() => {
  return routeFrameIds.flatMap((frameId) => {
    const frame = framesById.get(frameId);

    if (!frame) {
      return [];
    }

    const scene = scenesById.get(frame.sceneId);

    return [{ frameId, label: scene?.title ?? frame.label }];
  });
}, [framesById, routeFrameIds, scenesById]);

const ribbonWaypoints = useMemo(() => {
  return routeWaypoints({ frames, routeFrameIds, scenes });
}, [frames, routeFrameIds, scenes]);
```

3. Route-edit handlers — after `appendCurrentFrameToRoute`:

```ts
const moveRouteStop = useCallback(
  (frameId: string, direction: -1 | 1) => {
    setRouteFrameIds((current) => {
      const next = moveFrameInRoute(current, frameId, direction);

      if (next !== current) {
        const activeId = current[activeRouteIndex];

        if (activeId) {
          setActiveRouteIndex(next.indexOf(activeId));
        }
      }

      return next;
    });
  },
  [activeRouteIndex],
);

const removeRouteStop = useCallback(
  (frameId: string) => {
    setRouteFrameIds((current) => {
      const removedIndex = current.indexOf(frameId);
      const next = removeFrameFromRoute(current, frameId);

      if (next === current) {
        return current;
      }

      // Value-set (never a functional update) so StrictMode's double-invoked
      // updater stays idempotent, matching appendCurrentFrameToRoute.
      const nextActive =
        removedIndex > activeRouteIndex
          ? activeRouteIndex
          : removedIndex < activeRouteIndex
            ? activeRouteIndex - 1
            : // The active stop itself was removed: point at the next
              // survivor, or the new last stop, without moving the camera.
              Math.max(0, Math.min(activeRouteIndex, next.length - 1));

      setActiveRouteIndex(nextActive);

      return next;
    });
  },
  [activeRouteIndex],
);
```

4. Command dispatch — add cases before `"deck.stack.toggle"` (and add `routeFrameIds`, `moveRouteStop`, `removeRouteStop` to the `dispatchCommand` dependency array):

```ts
case "route.move.earlier": {
  const activeStopId = routeFrameIds[activeRouteIndex];

  if (activeStopId) {
    moveRouteStop(activeStopId, -1);
  }
  return;
}
case "route.move.later": {
  const activeStopId = routeFrameIds[activeRouteIndex];

  if (activeStopId) {
    moveRouteStop(activeStopId, 1);
  }
  return;
}
case "route.remove.current": {
  const activeStopId = routeFrameIds[activeRouteIndex];

  if (activeStopId) {
    removeRouteStop(activeStopId);
  }
  return;
}
```

5. Shell attributes — add the scale band to `<main>` (import is already there: `scaleBandForScale`):

```tsx
<main
  className="app-shell"
  aria-label="Shuttle workbench"
  data-scale-band={scaleBandForScale(viewport.scale)}
  ...
```

6. Render — pass ribbon props to `CanvasPlane` and mount the rail after `<WorkbenchChrome ... />`:

```tsx
<CanvasPlane
  ...existing props...
  routeWaypoints={ribbonWaypoints}
  routeActiveIndex={activeRouteIndex}
  onRouteStopSelect={(frameId) => focusFrameById(frameId)}
/>
...
<PresenterRail
  stops={railStops}
  activeIndex={activeRouteIndex}
  isVisible={isChromeVisible && !stagedSceneId}
  onSelect={focusRouteFrameByIndex}
  onMove={moveRouteStop}
  onRemove={removeRouteStop}
/>
```

- [ ] **Step 5: Wire CanvasPlane.tsx**

Add to the props type and destructuring:

```ts
import { RouteRibbon } from "./RouteRibbon";
import type { RouteWaypoint } from "./routePath";

// in CanvasPlaneProps:
routeWaypoints?: RouteWaypoint[];
routeActiveIndex?: number;
onRouteStopSelect?: (frameId: string) => void;
```

Render the ribbon inside `.canvas-plane`, **before** `<SceneRenderer />` so scene cards paint over long path crossings (stacked scenes hide the ribbon entirely):

```tsx
<div className="canvas-plane" style={...existing...}>
  {deckLayoutMode !== "stack" && routeWaypoints && routeWaypoints.length > 0 ? (
    <RouteRibbon
      waypoints={routeWaypoints}
      activeIndex={routeActiveIndex ?? 0}
      scale={viewport.scale}
      onWaypointClick={onRouteStopSelect}
    />
  ) : null}
  <SceneRenderer ... />
</div>
```

- [ ] **Step 6: Style ribbon and rail in global.css**

Add after the `.scene-frame-marker` block:

```css
.route-ribbon {
  position: absolute;
  overflow: visible;
  pointer-events: none;
  transition: opacity 400ms ease;
}

.app-shell[data-scale-band="detail"] .route-ribbon {
  opacity: 0.15;
}

.route-ribbon-path {
  fill: none;
  stroke: rgba(41, 98, 255, 0.38);
  stroke-linecap: round;
}

.route-ribbon-marker {
  pointer-events: auto;
  cursor: pointer;
}

.route-ribbon-marker circle {
  fill: var(--shuttle-color-panel);
  stroke: var(--shuttle-color-accent);
}

.route-ribbon-marker text {
  fill: var(--shuttle-color-accent);
  font-family: var(--shuttle-type-mono-family);
  font-weight: 700;
}

.route-ribbon-marker[data-route-stop-status="visited"] circle {
  fill: var(--shuttle-color-accent);
}

.route-ribbon-marker[data-route-stop-status="visited"] text {
  fill: var(--shuttle-color-panel);
}

.route-ribbon-marker[data-route-stop-status="current"] circle {
  stroke: var(--shuttle-color-accent-warm);
  fill: var(--shuttle-color-accent);
}

.route-ribbon-marker[data-route-stop-status="current"] text {
  fill: var(--shuttle-color-panel);
}

.route-ribbon-marker:focus-visible {
  outline: none;
}

.route-ribbon-marker:focus-visible circle {
  stroke: var(--shuttle-color-accent-warm);
}
```

Add before the `.command-palette` block:

```css
.presenter-rail {
  position: absolute;
  bottom: calc(var(--shuttle-space-4) + 6.5rem);
  left: 50%;
  transform: translateX(-50%);
  z-index: 18;
  max-width: min(58rem, calc(100% - var(--shuttle-space-8)));
  overflow-x: auto;
  padding: var(--shuttle-space-2);
  border: 1px solid rgba(21, 23, 31, 0.08);
  border-radius: var(--shuttle-radius-chip);
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(12px);
  box-shadow: 0 12px 36px rgba(21, 23, 31, 0.12);
}

.presenter-rail-stops {
  display: flex;
  align-items: center;
  gap: var(--shuttle-space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.presenter-rail-stop {
  display: inline-flex;
  align-items: center;
  gap: var(--shuttle-space-1);
  white-space: nowrap;
}

.presenter-rail-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--shuttle-space-2);
  min-height: 2rem;
  padding: 0 var(--shuttle-space-3);
  border: 1px solid rgba(21, 23, 31, 0.1);
  border-radius: var(--shuttle-radius-chip);
  background: rgba(255, 255, 255, 0.8);
  color: var(--shuttle-color-ink);
  cursor: pointer;
}

.presenter-rail-chip:hover,
.presenter-rail-chip:focus-visible {
  background: var(--shuttle-color-panel-alt);
  outline: 2px solid rgba(41, 98, 255, 0.35);
  outline-offset: 2px;
}

.presenter-rail-stop-active .presenter-rail-chip {
  border-color: rgba(41, 98, 255, 0.5);
  background: var(--shuttle-color-panel-alt);
  box-shadow: 0 0 0 1px rgba(41, 98, 255, 0.24);
}

.presenter-rail-number {
  min-width: 1.4rem;
  padding: 0.08rem 0.3rem;
  border-radius: var(--shuttle-radius-chip);
  background: var(--shuttle-color-accent);
  color: var(--shuttle-color-panel);
  font-family: var(--shuttle-type-mono-family);
  font-size: 0.72rem;
  font-weight: 700;
  text-align: center;
}

.presenter-rail-label {
  max-width: 11rem;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 0.85rem;
}

.presenter-rail-tools {
  display: inline-flex;
  gap: 2px;
  opacity: 0;
  transition: opacity 160ms ease;
}

.presenter-rail-stop:hover .presenter-rail-tools,
.presenter-rail-stop:focus-within .presenter-rail-tools {
  opacity: 1;
}

.presenter-rail-tool {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  border: 1px solid rgba(21, 23, 31, 0.1);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.85);
  color: var(--shuttle-color-muted);
  cursor: pointer;
}

.presenter-rail-tool:hover:not(:disabled),
.presenter-rail-tool:focus-visible {
  color: var(--shuttle-color-ink);
  background: var(--shuttle-color-panel-alt);
}

.presenter-rail-tool:disabled {
  opacity: 0.35;
  cursor: default;
}
```

In the existing narrow-screen `@media` block (where `.workbench-chrome` goes column), add:

```css
.presenter-rail {
  bottom: calc(var(--shuttle-space-4) + 14rem);
  max-width: calc(100% - var(--shuttle-space-4));
}
```

- [ ] **Step 7: Run the appended tests, then the full gate**

Run: `npx vitest run src/App.test.tsx src/styles/globalCss.test.ts`
Expected: PASS (all new and existing cases).

Run: `npx tsc -b && npx vitest run`
Expected: clean build, full suite green.

- [ ] **Step 8: Commit**

```bash
git add src/App.tsx src/App.test.tsx src/canvas/CanvasPlane.tsx src/styles/global.css src/styles/globalCss.test.ts
git commit -m "feat: wire route ribbon and presenter rail into the workbench"
```

---

### Task 7: Canvas-language and roadmap docs

**Files:**
- Modify: `docs/canvas-language.md`
- Modify: `docs/roadmap.md` (Now section)

- [ ] **Step 1: Add the new terms**

In `docs/canvas-language.md` Spatial Terms, after the `Route` entry:

```markdown
- `Route Ribbon` - the drawn route path on the canvas: a smooth line through numbered stop markers berthed under each routed scene.
- `Presenter Rail` - the docked strip of route stops with jump, reorder, and remove controls.
```

In Initial pilot actions, after `Route Next`:

```markdown
- `Jump to Route Stop` - click a route ribbon marker or presenter rail chip to fly to that stop.
- `Reorder Route` - move a route stop earlier or later from the rail, the palette, or the `[` / `]` keys.
- `Remove Route Stop` - drop a stop from the route via the rail or palette.
```

Bump the frontmatter `updated:` to `2026-07-08`.

- [ ] **Step 2: Record the slice in the roadmap Now section**

Add a bullet to `## Now` in `docs/roadmap.md`:

```markdown
- The route is now visible and drivable: a route ribbon (smooth counter-scaled path with numbered stop markers, hidden while stacked, faded at detail zoom) draws the deck's path on the canvas, and a presenter rail docks jump/reorder/remove controls above the chrome. Route edits stay session-local until the write-back slice. See [specs/2026-07-08-route-ribbon-presenter-rail-design.md](specs/2026-07-08-route-ribbon-presenter-rail-design.md).
```

Bump the roadmap frontmatter `updated:` date if present.

- [ ] **Step 3: Full gate and commit**

```bash
npx tsc -b && npx vitest run
git add docs/canvas-language.md docs/roadmap.md
git commit -m "docs: name the route ribbon and presenter rail in the canvas language"
```

---

## Verification (after all tasks)

1. Start the preview via `.claude/launch.json` (`shuttle-dev`, port 5188).
2. Default deck (`?deck=demo`): ribbon visible under the five scenes, markers 1–5, rail docked above the chrome.
3. Press `O` (fit deck): ribbon reads as constant-width ink; markers stay dot-sized.
4. Click marker 3: camera flies, rail chip 3 goes current.
5. Press `]` twice, watch the rail reorder live; press `[` to restore.
6. Remove a stop from the rail; counter drops to /4; camera does not move.
7. `S` (stack): ribbon disappears; arrows still walk the (edited) route.
8. Zoom to detail band: ribbon fades.
9. Narrow the window (~420px): the rail scrolls internally, no page overflow.
10. Console: no errors or hook-order warnings on a **fresh** preview session.
