---
kind: plan
status: hardened
updated: 2026-07-08
---
# Drag-Reorder and Live Route Thread Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the presenter rail with direct manipulation — drag a scene card on the zoomed-out map to reorder the deck (everything re-seats onto stable slots) while the route ribbon re-threads live — per `docs/specs/2026-07-08-drag-reorder-route-thread-design.md`.

**Architecture:** Pure slot-model operations in `canvasModel` (slots = positions of routed scenes by route index; reorder permutes occupants, never geometry). A `useSceneDrag` hook owns pointer bookkeeping; `CanvasPlane` owns the transient drag preview (display scenes, preview order, preview waypoints) and now derives ribbon waypoints itself; `App` owns the single commit path (`applyRouteFrameOrder`) shared by drag-drop, `[` / `]`, and the palette. `RouteRibbon` gains an id-matched coordinate tween so the thread glides with the cards on commit.

**Tech Stack:** React 19, TypeScript, Vitest + Testing Library (jsdom, fake-rAF pattern from `useViewportController.test.ts`), plain CSS with string-contract tests.

**Gate for every task:** scoped tests in the loop; full gate before each commit, from the worktree root:

```bash
npx tsc -b && npx vitest run
```

(160 tests green before this plan; never gate on vitest alone.)

**Execution notes for the orchestrator (not part of any task):**
- Tasks 1, 2, 3 are file-disjoint — safe for a files-only fan-out (agents write only their listed files, run only their scoped vitest, never git/tsc; orchestrator gates and commits serially).
- Tasks 4, 5, 6 share `App.tsx` / `global.css` / tests — orchestrator-serial, in order (4 keeps the suite green through the rail removal before 5 rewires).

---

### Task 1: Slot-model operations in canvasModel

**Files:**
- Modify: `src/workbench/canvasModel.ts` (after `removeFrameFromRoute`)
- Test: `src/workbench/canvasModel.test.ts` (append)

- [ ] **Step 1: Write the failing tests**

Append to `src/workbench/canvasModel.test.ts` (add `routeSlotsForScenes`, `previewDeckOrder`, `reseatScenesForOrder` to the canvasModel imports; reuse the file's scene-factory helper if one exists, otherwise use this local one inside the describe):

```ts
describe("slot model", () => {
  function slotScene(id: string, x: number, y: number): SceneDefinition {
    return { id, kind: "title", x, y, width: 960, height: 540, title: `${id} scene` };
  }

  const scenes = [slotScene("a", 0, 0), slotScene("b", 1200, 120), slotScene("c", 2400, 0)];

  it("orders slots by the route and skips unknown scenes", () => {
    expect(routeSlotsForScenes({ scenes, routeSceneIds: ["c", "ghost", "a"] })).toEqual([
      { sceneId: "c", x: 2400, y: 0 },
      { sceneId: "a", x: 0, y: 0 },
    ]);
  });

  it("previews the order by x with the dragged scene at its live position", () => {
    const slots = routeSlotsForScenes({ scenes, routeSceneIds: ["a", "b", "c"] });

    expect(
      previewDeckOrder({ slots, draggedSceneId: "c", dragPosition: { x: -50, y: 0 } }),
    ).toEqual(["c", "a", "b"]);
    expect(
      previewDeckOrder({ slots, draggedSceneId: "a", dragPosition: { x: 1300, y: 0 } }),
    ).toEqual(["b", "a", "c"]);
    expect(
      previewDeckOrder({ slots, draggedSceneId: "a", dragPosition: { x: 9000, y: 0 } }),
    ).toEqual(["b", "c", "a"]);
  });

  it("keeps the order when the dragged scene is not routed", () => {
    const slots = routeSlotsForScenes({ scenes, routeSceneIds: ["a", "b"] });

    expect(
      previewDeckOrder({ slots, draggedSceneId: "c", dragPosition: { x: -50, y: 0 } }),
    ).toEqual(["a", "b"]);
  });

  it("re-seats routed scenes onto their order's slots and leaves the rest alone", () => {
    const slots = routeSlotsForScenes({ scenes, routeSceneIds: ["a", "b"] });
    const reseated = reseatScenesForOrder({ scenes, slots, orderedSceneIds: ["b", "a"] });

    expect(reseated.map((scene) => scene.id)).toEqual(["a", "b", "c"]);
    expect(reseated[0]).toMatchObject({ id: "a", x: 1200, y: 120 });
    expect(reseated[1]).toMatchObject({ id: "b", x: 0, y: 0 });
    // Unrouted scene keeps its identity, not just its values.
    expect(reseated[2]).toBe(scenes[2]);
  });

  it("returns already-seated scenes by reference", () => {
    const slots = routeSlotsForScenes({ scenes, routeSceneIds: ["a", "b"] });
    const reseated = reseatScenesForOrder({ scenes, slots, orderedSceneIds: ["a", "b"] });

    expect(reseated[0]).toBe(scenes[0]);
    expect(reseated[1]).toBe(scenes[1]);
  });
});
```

- [ ] **Step 2: Run to verify FAIL**

Run: `npx vitest run src/workbench/canvasModel.test.ts`
Expected: FAIL — `routeSlotsForScenes is not a function`.

- [ ] **Step 3: Implement**

In `src/workbench/canvasModel.ts`, after `removeFrameFromRoute`:

```ts
export type RouteSlot = {
  sceneId: string;
  x: number;
  y: number;
};

type RouteSlotsForScenesOptions = {
  scenes: SceneDefinition[];
  routeSceneIds: string[];
};

type PreviewDeckOrderOptions = {
  slots: RouteSlot[];
  draggedSceneId: string;
  dragPosition: Point;
};

type ReseatScenesForOrderOptions = {
  scenes: SceneDefinition[];
  slots: RouteSlot[];
  orderedSceneIds: string[];
};

/**
 * Slots are the deck's stable geometry: the positions of routed scenes,
 * indexed by route order. Reordering permutes which scene occupies which
 * slot; the slot set itself never moves.
 */
export function routeSlotsForScenes({ scenes, routeSceneIds }: RouteSlotsForScenesOptions): RouteSlot[] {
  const scenesById = new Map(scenes.map((scene) => [scene.id, scene]));

  return routeSceneIds.flatMap((sceneId) => {
    const scene = scenesById.get(sceneId);

    return scene ? [{ sceneId, x: scene.x, y: scene.y }] : [];
  });
}

/**
 * Order by x (y tiebreak) with the dragged scene at its live position.
 * Deck slot constellations are x-monotonic today, so x-order equals route
 * order; revisit the projection when decks stop being row-ish.
 */
export function previewDeckOrder({ slots, draggedSceneId, dragPosition }: PreviewDeckOrderOptions): string[] {
  if (!slots.some((slot) => slot.sceneId === draggedSceneId)) {
    return slots.map((slot) => slot.sceneId);
  }

  return slots
    .map((slot) =>
      slot.sceneId === draggedSceneId
        ? { sceneId: slot.sceneId, x: dragPosition.x, y: dragPosition.y }
        : slot,
    )
    .sort((first, second) => first.x - second.x || first.y - second.y)
    .map((entry) => entry.sceneId);
}

export function reseatScenesForOrder({ scenes, slots, orderedSceneIds }: ReseatScenesForOrderOptions): SceneDefinition[] {
  const slotBySceneId = new Map<string, RouteSlot>();

  orderedSceneIds.forEach((sceneId, index) => {
    const slot = slots[index];

    if (slot) {
      slotBySceneId.set(sceneId, slot);
    }
  });

  return scenes.map((scene) => {
    const slot = slotBySceneId.get(scene.id);

    if (!slot || (scene.x === slot.x && scene.y === slot.y)) {
      return scene;
    }

    return { ...scene, x: slot.x, y: slot.y };
  });
}
```

- [ ] **Step 4: Run to verify PASS**

Run: `npx vitest run src/workbench/canvasModel.test.ts`

- [ ] **Step 5: Full gate and commit** (orchestrator, if fanned out)

```bash
npx tsc -b && npx vitest run
git add src/workbench/canvasModel.ts src/workbench/canvasModel.test.ts
git commit -m "feat: slot model for deck order and re-seating"
```

---

### Task 2: RouteRibbon commit tween

**Files:**
- Modify: `src/canvas/RouteRibbon.tsx`
- Test: `src/canvas/RouteRibbon.test.tsx` (append a describe; existing tests must keep passing)

Read `src/canvas/useViewportController.test.ts` first and mirror its fake-rAF harness (queued callbacks + manually advanced timestamps).

- [ ] **Step 1: Write the failing tests**

Append to `src/canvas/RouteRibbon.test.tsx`:

```tsx
describe("RouteRibbon reorder tween", () => {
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

  function markerX(frameId: string): number {
    const marker = document.querySelector(`[aria-label*=": ${frameId}"]`);
    const transform = marker?.getAttribute("transform") ?? "";
    return Number.parseFloat(transform.replace("translate(", ""));
  }

  const before: RouteWaypoint[] = [
    { frameId: "a frame", label: "a frame", x: 100, y: 500 },
    { frameId: "b frame", label: "b frame", x: 900, y: 500 },
  ];
  // Same ids, swapped berths — a reorder commit.
  const after: RouteWaypoint[] = [
    { frameId: "b frame", label: "b frame", x: 100, y: 500 },
    { frameId: "a frame", label: "a frame", x: 900, y: 500 },
  ];

  it("glides markers from their old berths to their new ones by frame id", () => {
    const { rerender } = render(<RouteRibbon waypoints={before} activeIndex={0} scale={1} />);

    rerender(<RouteRibbon waypoints={after} activeIndex={0} scale={1} />);
    advance(0);

    // Mid-tween: "a frame" has left 100 but not yet reached 900.
    advance(340);
    const midway = markerX("a frame");
    expect(midway).toBeGreaterThan(100);
    expect(midway).toBeLessThan(900);

    advance(680);
    expect(markerX("a frame")).toBe(900);
    expect(markerX("b frame")).toBe(100);
  });

  it("snaps instantly when the id set changes", () => {
    const { rerender } = render(<RouteRibbon waypoints={before} activeIndex={0} scale={1} />);

    rerender(
      <RouteRibbon
        waypoints={[{ frameId: "c frame", label: "c frame", x: 400, y: 500 }]}
        activeIndex={0}
        scale={1}
      />,
    );

    expect(markerX("c frame")).toBe(400);
    expect(frameQueue).toHaveLength(0);
  });

  it("snaps instantly when animation is disabled or motion is reduced", () => {
    const { rerender } = render(
      <RouteRibbon waypoints={before} activeIndex={0} scale={1} animateChanges={false} />,
    );

    rerender(<RouteRibbon waypoints={after} activeIndex={0} scale={1} animateChanges={false} />);

    expect(markerX("a frame")).toBe(900);
    expect(frameQueue).toHaveLength(0);

    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({ matches: query.includes("prefers-reduced-motion"), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList,
    );
    const second = render(<RouteRibbon waypoints={before} activeIndex={0} scale={1} />);
    second.rerender(<RouteRibbon waypoints={after} activeIndex={0} scale={1} />);

    expect(frameQueue).toHaveLength(0);
  });
});
```

Add `act` to the testing-library import and `RouteWaypoint` type import if not present; add `beforeEach`/`afterEach`/`vi` to the vitest import.

- [ ] **Step 2: Run to verify FAIL**

Run: `npx vitest run src/canvas/RouteRibbon.test.tsx`
Expected: the three new tests fail (no tween — mid-tween assertion sees 900 immediately, or `animateChanges` prop unknown); the six existing tests still pass.

- [ ] **Step 3: Implement the tween**

Rework `src/canvas/RouteRibbon.tsx`: add an `animateChanges?: boolean` prop (default `true`) and render from tweened display waypoints. Full replacement of the component's state/lifecycle (the SVG markup below is unchanged from today except it maps over `displayWaypoints` and reads labels/numbers from the prop order):

```tsx
import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { routeBounds, routePathD, type RouteWaypoint } from "./routePath";

type RouteRibbonProps = {
  waypoints: RouteWaypoint[];
  activeIndex: number;
  scale: number;
  animateChanges?: boolean;
  onWaypointClick?: (frameId: string) => void;
};

// ... existing STROKE_/MARKER_/NUMBER_/RIBBON_MARGIN constants unchanged ...

// Matches the scene cards' --shuttle-motion-smooth glide so the thread
// travels with the cards on a reorder commit.
const TWEEN_MS = 680;

function easeSmooth(t: number): number {
  return 1 - (1 - t) ** 3;
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
}

function sameFrameIds(first: RouteWaypoint[], second: RouteWaypoint[]): boolean {
  if (first.length !== second.length) {
    return false;
  }

  const ids = new Set(first.map((waypoint) => waypoint.frameId));

  return second.every((waypoint) => ids.has(waypoint.frameId));
}

export function RouteRibbon({
  waypoints,
  activeIndex,
  scale,
  animateChanges = true,
  onWaypointClick,
}: RouteRibbonProps) {
  const [displayWaypoints, setDisplayWaypoints] = useState(waypoints);
  const displayRef = useRef(waypoints);
  const frameRef = useRef<number | null>(null);
  displayRef.current = displayWaypoints;

  useEffect(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }

    const from = new Map(displayRef.current.map((waypoint) => [waypoint.frameId, waypoint]));
    const coordinatesChanged = waypoints.some((waypoint) => {
      const origin = from.get(waypoint.frameId);

      return !origin || origin.x !== waypoint.x || origin.y !== waypoint.y;
    });
    const shouldTween =
      animateChanges && !prefersReducedMotion() && sameFrameIds(displayRef.current, waypoints);

    // Also skip when nothing moved (e.g. mount, unrelated re-render): a
    // no-op tween would still queue animation frames.
    if (!shouldTween || !coordinatesChanged) {
      setDisplayWaypoints(waypoints);
      return;
    }

    const startedAt = performance.now();

    function step(timestamp: number) {
      const progress = Math.min(1, (timestamp - startedAt) / TWEEN_MS);
      const eased = easeSmooth(progress);

      setDisplayWaypoints(
        waypoints.map((waypoint) => {
          const origin = from.get(waypoint.frameId) ?? waypoint;

          return {
            ...waypoint,
            x: origin.x + (waypoint.x - origin.x) * eased,
            y: origin.y + (waypoint.y - origin.y) * eased,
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
  }, [waypoints, animateChanges]);

  const bounds = routeBounds(displayWaypoints, RIBBON_MARGIN);

  if (!bounds) {
    return null;
  }

  // ... strokeWidth/markerRadius/numberSize computed as today ...
  const localPoints = displayWaypoints.map((waypoint) => ({
    x: waypoint.x - bounds.x,
    y: waypoint.y - bounds.y,
  }));
  const pathD = routePathD(localPoints);

  // ... activate/handleMarkerKeyDown as today ...
  // ... return the same SVG as today, mapping displayWaypoints for coordinates
  //     (transform/localPoints) while status/number/label come from index and
  //     waypoint fields as before ...
}
```

Important detail: when the incoming `waypoints` differ only in coordinates, the render before the effect fires still shows the OLD coordinates because `displayWaypoints` hasn't updated — that is the correct first frame of the tween. The effect then animates toward the new targets.

One edge the first test exercises: `advance(0)` runs the first queued frame at `timestamp === startedAt` (progress 0), which must re-render at the origin positions, then queue the next frame.

- [ ] **Step 4: Run to verify PASS**

Run: `npx vitest run src/canvas/RouteRibbon.test.tsx`
Expected: all 9 tests pass.

- [ ] **Step 5: Full gate and commit** (orchestrator, if fanned out)

```bash
npx tsc -b && npx vitest run
git add src/canvas/RouteRibbon.tsx src/canvas/RouteRibbon.test.tsx
git commit -m "feat: tween the route thread with the gliding cards"
```

---

### Task 3: useSceneDrag hook

**Files:**
- Create: `src/canvas/useSceneDrag.ts`
- Test: `src/canvas/useSceneDrag.test.tsx`

- [ ] **Step 1: Write the failing tests**

Create `src/canvas/useSceneDrag.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { SceneDefinition } from "../scenes/types";
import type { Point, ViewportState } from "./viewport";
import { useSceneDrag } from "./useSceneDrag";

const scenes: SceneDefinition[] = [
  { id: "a", kind: "title", x: 100, y: 100, width: 960, height: 540, title: "a scene" },
];

function Probe({
  viewport,
  isEnabled,
  onDrop,
}: {
  viewport: ViewportState;
  isEnabled: boolean;
  onDrop: (sceneId: string, position: Point) => void;
}) {
  const drag = useSceneDrag({ scenes, viewport, isEnabled, onDrop });

  return (
    <div
      data-testid="surface"
      onPointerDown={(event) => {
        drag.onScenePointerDown(event);
      }}
      onPointerMove={drag.onPointerMove}
      onPointerUp={drag.onPointerUp}
      onPointerCancel={drag.onPointerCancel}
      onClick={(event) => {
        if (drag.consumeClickSuppression()) {
          event.stopPropagation();
        }
      }}
    >
      <div data-scene-id="a" data-testid="card-a" />
      <output data-testid="drag-state">
        {drag.drag ? `${drag.drag.sceneId}@${drag.drag.position.x},${drag.drag.position.y}` : "idle"}
      </output>
    </div>
  );
}

describe("useSceneDrag", () => {
  const viewport: ViewportState = { x: 0, y: 0, scale: 0.5 };

  it("stays idle under the drag threshold, then tracks in canvas coordinates", () => {
    const onDrop = vi.fn();
    render(<Probe viewport={viewport} isEnabled onDrop={onDrop} />);
    const card = screen.getByTestId("card-a");
    const state = screen.getByTestId("drag-state");

    // Pointer grabs at screen (60, 60) = canvas (120, 120); scene origin is
    // (100, 100), so the grab offset inside the card is (20, 20).
    fireEvent.pointerDown(card, { pointerId: 1, clientX: 60, clientY: 60 });
    fireEvent.pointerMove(card, { pointerId: 1, clientX: 62, clientY: 61 });
    expect(state).toHaveTextContent("idle");

    // Screen (160, 60) = canvas (320, 120); minus grab offset = (300, 100).
    fireEvent.pointerMove(card, { pointerId: 1, clientX: 160, clientY: 60 });
    expect(state).toHaveTextContent("a@300,100");

    fireEvent.pointerUp(card, { pointerId: 1, clientX: 160, clientY: 60 });
    expect(onDrop).toHaveBeenCalledWith("a", { x: 300, y: 100 });
    expect(state).toHaveTextContent("idle");
  });

  it("suppresses exactly one click after a completed drag", () => {
    const onDrop = vi.fn();
    render(<Probe viewport={viewport} isEnabled onDrop={onDrop} />);
    const card = screen.getByTestId("card-a");

    fireEvent.pointerDown(card, { pointerId: 1, clientX: 60, clientY: 60 });
    fireEvent.pointerMove(card, { pointerId: 1, clientX: 160, clientY: 60 });
    fireEvent.pointerUp(card, { pointerId: 1, clientX: 160, clientY: 60 });

    const outerClick = vi.fn();
    window.addEventListener("click", outerClick, { once: true });
    fireEvent.click(card);
    expect(outerClick).not.toHaveBeenCalled();

    window.addEventListener("click", outerClick, { once: true });
    fireEvent.click(card);
    expect(outerClick).toHaveBeenCalled();
  });

  it("claims nothing when disabled or off-card, and cancels cleanly", () => {
    const onDrop = vi.fn();
    const { rerender } = render(<Probe viewport={viewport} isEnabled={false} onDrop={onDrop} />);
    const card = screen.getByTestId("card-a");
    const state = screen.getByTestId("drag-state");

    fireEvent.pointerDown(card, { pointerId: 1, clientX: 60, clientY: 60 });
    fireEvent.pointerMove(card, { pointerId: 1, clientX: 160, clientY: 60 });
    expect(state).toHaveTextContent("idle");

    rerender(<Probe viewport={viewport} isEnabled onDrop={onDrop} />);
    fireEvent.pointerDown(screen.getByTestId("surface"), { pointerId: 2, clientX: 60, clientY: 60 });
    fireEvent.pointerMove(screen.getByTestId("surface"), { pointerId: 2, clientX: 160, clientY: 60 });
    expect(state).toHaveTextContent("idle");

    fireEvent.pointerDown(card, { pointerId: 3, clientX: 60, clientY: 60 });
    fireEvent.pointerMove(card, { pointerId: 3, clientX: 160, clientY: 60 });
    expect(state).not.toHaveTextContent("idle");
    fireEvent.pointerCancel(card, { pointerId: 3 });
    expect(state).toHaveTextContent("idle");
    expect(onDrop).not.toHaveBeenCalled();
  });
});
```

Note the second `pointerDown` in the third test targets the surface itself (no `[data-scene-id]` ancestor), so the hook must not claim it.

- [ ] **Step 2: Run to verify FAIL**

Run: `npx vitest run src/canvas/useSceneDrag.test.tsx`
Expected: FAIL — cannot resolve `./useSceneDrag`.

- [ ] **Step 3: Implement**

Create `src/canvas/useSceneDrag.ts`:

```ts
import { useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { SceneDefinition } from "../scenes/types";
import { screenPointToCanvasPoint } from "../workbench/canvasModel";
import type { Point, ViewportState } from "./viewport";

// Matches useCanvasGestures: below this a press is a click, above it a drag.
const DRAG_START_THRESHOLD = 4;

type SceneDragOptions = {
  scenes: SceneDefinition[];
  viewport: ViewportState;
  isEnabled: boolean;
  onDrop: (sceneId: string, position: Point) => void;
};

type SceneDragState = {
  sceneId: string;
  position: Point;
};

type DragCandidate = {
  pointerId: number;
  sceneId: string;
  startScreen: Point;
  grabOffset: Point;
};

export function useSceneDrag({ scenes, viewport, isEnabled, onDrop }: SceneDragOptions) {
  const [drag, setDrag] = useState<SceneDragState | null>(null);
  const candidateRef = useRef<DragCandidate | null>(null);
  const suppressClickRef = useRef(false);

  function positionForEvent(event: ReactPointerEvent<HTMLElement>, candidate: DragCandidate): Point {
    const canvasPoint = screenPointToCanvasPoint({
      viewport,
      point: { x: event.clientX, y: event.clientY },
    });

    return {
      x: canvasPoint.x - candidate.grabOffset.x,
      y: canvasPoint.y - candidate.grabOffset.y,
    };
  }

  /** Returns true when the pointer was claimed for a card gesture. */
  function onScenePointerDown(event: ReactPointerEvent<HTMLElement>): boolean {
    if (!isEnabled || candidateRef.current || !(event.target instanceof Element)) {
      return false;
    }

    const sceneId = event.target.closest<HTMLElement>("[data-scene-id]")?.dataset.sceneId;
    const scene = sceneId ? scenes.find((candidate) => candidate.id === sceneId) : undefined;

    if (!sceneId || !scene) {
      return false;
    }

    const canvasPoint = screenPointToCanvasPoint({
      viewport,
      point: { x: event.clientX, y: event.clientY },
    });

    candidateRef.current = {
      pointerId: event.pointerId,
      sceneId,
      startScreen: { x: event.clientX, y: event.clientY },
      grabOffset: { x: canvasPoint.x - scene.x, y: canvasPoint.y - scene.y },
    };

    return true;
  }

  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    const candidate = candidateRef.current;

    if (!candidate || candidate.pointerId !== event.pointerId) {
      return;
    }

    if (!drag) {
      const distance = Math.hypot(
        event.clientX - candidate.startScreen.x,
        event.clientY - candidate.startScreen.y,
      );

      if (distance < DRAG_START_THRESHOLD) {
        return;
      }

      // jsdom has no pointer capture; guard the whole pair.
      if (
        event.currentTarget instanceof HTMLElement &&
        typeof event.currentTarget.setPointerCapture === "function"
      ) {
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Capture is an enhancement; the drag works without it.
        }
      }
    }

    setDrag({ sceneId: candidate.sceneId, position: positionForEvent(event, candidate) });
  }

  function onPointerUp(event: ReactPointerEvent<HTMLElement>) {
    const candidate = candidateRef.current;

    if (!candidate || candidate.pointerId !== event.pointerId) {
      return;
    }

    candidateRef.current = null;

    if (drag) {
      suppressClickRef.current = true;
      onDrop(drag.sceneId, drag.position);
      setDrag(null);
    }
  }

  function onPointerCancel(event: ReactPointerEvent<HTMLElement>) {
    if (candidateRef.current && candidateRef.current.pointerId !== event.pointerId) {
      return;
    }

    candidateRef.current = null;
    setDrag(null);
  }

  /** True once, immediately after a drop — swallow the synthetic click. */
  function consumeClickSuppression(): boolean {
    const suppress = suppressClickRef.current;

    suppressClickRef.current = false;

    return suppress;
  }

  return { drag, onScenePointerDown, onPointerMove, onPointerUp, onPointerCancel, consumeClickSuppression };
}
```

- [ ] **Step 4: Run to verify PASS**

Run: `npx vitest run src/canvas/useSceneDrag.test.tsx`

- [ ] **Step 5: Full gate and commit** (orchestrator, if fanned out)

```bash
npx tsc -b && npx vitest run
git add src/canvas/useSceneDrag.ts src/canvas/useSceneDrag.test.tsx
git commit -m "feat: scene drag pointer hook with click suppression"
```

---

### Task 4: Remove the presenter rail and workbench dock

**Files:**
- Delete: `src/app/PresenterRail.tsx`, `src/app/PresenterRail.test.tsx`
- Modify: `src/App.tsx`, `src/styles/global.css`
- Test: `src/App.test.tsx`, `src/styles/globalCss.test.ts`

Every step here lands in ONE commit so the suite never sees a half-removed rail.

- [ ] **Step 1: Delete the component and its test**

```bash
git rm src/app/PresenterRail.tsx src/app/PresenterRail.test.tsx
```

- [ ] **Step 2: Unwire App.tsx**

- Remove the `PresenterRail` import, the `railStops` memo, and the `scenesById` memo (its only consumer).
- Replace the `workbench-dock` wrapper block in the JSX with the bare `<WorkbenchChrome ... />` (same props), deleting the `<PresenterRail ... />` element and the wrapper comment/div.

- [ ] **Step 3: Restore chrome CSS and drop rail/dock styles**

In `src/styles/global.css`:
- Replace the `.workbench-dock { ... }` block and the `.workbench-chrome { width: 100%; display: flex; ... }` opener with the original absolute chrome:

```css
.workbench-chrome {
  position: absolute;
  bottom: var(--shuttle-space-4);
  left: var(--shuttle-space-4);
  right: var(--shuttle-space-4);
  z-index: 20;
  display: flex;
  /* ...rest of the block unchanged... */
```

- Delete every `.presenter-rail*` block (main section and the narrow-screen `@media` override).

- [ ] **Step 4: Update the CSS contract tests**

In `src/styles/globalCss.test.ts`, delete the two tests: `"scrolls the presenter rail inside its own bounds on narrow screens"` and `"docks the rail and chrome in one column so they can never overlap"`.

- [ ] **Step 5: Rewrite rail-dependent App tests**

In `src/App.test.tsx`:
- Delete `"shows the deck route on the presenter rail and jumps on stop select"` (marker-click jumping is already covered by `"draws the route ribbon through the deck and hides it while stacked"`).
- Delete `"hides the presenter rail with the chrome and while staged"`.
- Replace `"reorders the route with the bracket keys and rail controls"` with:

```tsx
it("reorders the route with the bracket keys", () => {
  render(<App deck={workbenchDeck} />);

  const readout = screen.getByTestId("canvas-state-readout");

  // The active stop (origin, index 0) moves later; the index follows it.
  fireEvent.keyDown(window, { key: "]" });

  expect(readout).toHaveTextContent("Route2/5");
  expect(
    screen.getByRole("button", { name: "Route stop 1: Annotation Callouts frame 001" }),
  ).toBeInTheDocument();

  fireEvent.keyDown(window, { key: "[" });

  expect(readout).toHaveTextContent("Route1/5");
  expect(
    screen.getByRole("button", { name: "Route stop 1: Infinite Canvas Workbench frame 001" }),
  ).toBeInTheDocument();
});
```

- In `"removes the active stop from the route via the palette without moving the camera"`, replace the rail assertion at the end with a ribbon one:

```tsx
  expect(screen.getAllByRole("button", { name: /^Route stop/ })).toHaveLength(4);
  expect(
    screen.queryByRole("button", { name: /Annotation Callouts/ }),
  ).not.toBeInTheDocument();
```

- In `"hands the active frame to the surviving stop when the active stop is removed"`, replace the rail-button removal with the palette flow:

```tsx
  fireEvent.keyDown(window, { key: "c" });
  fireEvent.change(screen.getByLabelText("Filter commands"), {
    target: { value: "remove stop" },
  });
  fireEvent.keyDown(screen.getByLabelText("Filter commands"), { key: "Enter" });
```

(keep the surrounding assertions: `Route2/4`, `data-frame-001`, the `r` no-op, and swap the final rail check for `expect(screen.queryByRole("button", { name: /Annotation Callouts/ })).not.toBeInTheDocument()`).

- [ ] **Step 6: Full gate and commit**

```bash
npx tsc -b && npx vitest run
git add -A
git commit -m "refactor: remove the presenter rail and its dock"
```

---

### Task 5: Drag-reorder integration (CanvasPlane preview + App commit path)

**Files:**
- Modify: `src/App.tsx`, `src/canvas/CanvasPlane.tsx`, `src/renderers/SceneRenderer.tsx`, `src/renderers/DomSceneRenderer.tsx`, `src/styles/global.css`
- Test: `src/App.test.tsx`, `src/styles/globalCss.test.ts`

- [ ] **Step 1: Write the failing App tests**

Append to `src/App.test.tsx`. Geometry cheat-sheet for the workbench deck at `scale=0.5` (screen = canvas × 0.5): origin (0,0), annotation (1200,120), data (2200,320), media (3180,160), custom (4300,420); route follows that order.

```tsx
it("drags a card between two others to reorder and re-seat the deck", async () => {
  window.history.replaceState(null, "", "/?presentation=self-demo&scene=origin&frame=origin-frame-001&layout=free&x=0&y=0&scale=0.5");
  render(<App deck={workbenchDeck} />);

  const readout = screen.getByTestId("canvas-state-readout");
  const canvasPlane = document.querySelector(".canvas-plane") as HTMLElement;
  const mediaNode = screen.getByTestId("scene-node-media");
  const beforeCamera = canvasPlane.style.transform;

  // Grab media at screen (1600, 90) = canvas (3200, 180): grab offset (20, 20).
  fireEvent.pointerDown(mediaNode, { pointerId: 1, clientX: 1600, clientY: 90 });
  // Screen (320, 90) = canvas (640, 180); card origin lands at (620, 160):
  // between origin (x 0) and annotation (x 1200).
  fireEvent.pointerMove(mediaNode, { pointerId: 1, clientX: 320, clientY: 90 });

  expect(mediaNode).toHaveStyle({ transform: "translate3d(620px, 160px, 0)" });
  // Mid-drag the ribbon already threads media as stop 2.
  expect(
    screen.getByRole("button", { name: "Route stop 2: Media Moments frame 001" }),
  ).toBeInTheDocument();

  fireEvent.pointerUp(mediaNode, { pointerId: 1, clientX: 320, clientY: 90 });

  // Media seats into slot 2 (annotation's old berth); the others shuffle up.
  expect(mediaNode).toHaveStyle({ transform: "translate3d(1200px, 120px, 0)" });
  expect(screen.getByTestId("scene-node-annotation")).toHaveStyle({
    transform: "translate3d(2200px, 320px, 0)",
  });
  expect(screen.getByTestId("scene-node-data")).toHaveStyle({
    transform: "translate3d(3180px, 160px, 0)",
  });
  expect(screen.getByTestId("scene-node-custom")).toHaveStyle({
    transform: "translate3d(4300px, 420px, 0)",
  });
  // The route follows: origin, media, annotation, data, custom.
  expect(
    screen.getByRole("button", { name: "Route stop 2: Media Moments frame 001" }),
  ).toBeInTheDocument();
  expect(readout).toHaveTextContent("Route1/5");
  // The camera never moves on a reorder.
  expect(canvasPlane.style.transform).toBe(beforeCamera);

  // The click that follows the drop must not trigger click-fit.
  fireEvent.click(mediaNode);
  expect(readout).toHaveTextContent("Scale0.5");
  expect(readout).toHaveTextContent("origin-frame-001");
});

it("keeps card presses as pans when zoomed in past the map band", () => {
  window.history.replaceState(null, "", "/?presentation=self-demo&scene=origin&frame=origin-frame-001&layout=free&x=0&y=0&scale=1");
  render(<App deck={workbenchDeck} />);

  const canvasPlane = document.querySelector(".canvas-plane") as HTMLElement;
  const originNode = screen.getByTestId("scene-node-origin");
  const beforeCamera = canvasPlane.style.transform;

  fireEvent.pointerDown(originNode, { pointerId: 1, clientX: 200, clientY: 200 });
  fireEvent.pointerMove(originNode, { pointerId: 1, clientX: 400, clientY: 200 });
  fireEvent.pointerUp(originNode, { pointerId: 1, clientX: 400, clientY: 200 });

  // The press panned the camera; the card kept its canvas position.
  expect(canvasPlane.style.transform).not.toBe(beforeCamera);
  expect(originNode).toHaveStyle({ transform: "translate3d(0px, 0px, 0)" });
  expect(
    screen.getByRole("button", { name: "Route stop 1: Infinite Canvas Workbench frame 001" }),
  ).toBeInTheDocument();
});

it("repositions an unrouted scene without touching the route", () => {
  window.history.replaceState(null, "", "/?presentation=self-demo&scene=origin&frame=origin-frame-001&layout=free&x=0&y=0&scale=0.5");
  render(<App deck={workbenchDeck} />);

  fireEvent.keyDown(window, { key: "n" });
  fireEvent.change(screen.getByLabelText("Scene title"), { target: { value: "Loose note" } });
  fireEvent.click(screen.getByRole("button", { name: "Create scene" }));

  // Creation focused the camera; zoom back out to the map band to drag.
  fireEvent.keyDown(window, { key: "-" });

  const readout = screen.getByTestId("canvas-state-readout");
  expect(readout).toHaveTextContent("Bandmap");

  const looseNode = screen.getByTestId("scene-node-scene-006");
  const before = looseNode.style.transform;

  fireEvent.pointerDown(looseNode, { pointerId: 1, clientX: 512, clientY: 384 });
  fireEvent.pointerMove(looseNode, { pointerId: 1, clientX: 700, clientY: 500 });
  fireEvent.pointerUp(looseNode, { pointerId: 1, clientX: 700, clientY: 500 });

  expect(looseNode.style.transform).not.toBe(before);
  expect(readout).toHaveTextContent("Route1/5");
  expect(screen.getAllByRole("button", { name: /^Route stop/ })).toHaveLength(5);
});

it("re-seats card positions when the bracket keys reorder the route", () => {
  render(<App deck={workbenchDeck} />);

  fireEvent.keyDown(window, { key: "]" });

  // origin and annotation swap slots as well as route indices.
  expect(screen.getByTestId("scene-node-origin")).toHaveStyle({
    transform: "translate3d(1200px, 120px, 0)",
  });
  expect(screen.getByTestId("scene-node-annotation")).toHaveStyle({
    transform: "translate3d(0px, 0px, 0)",
  });
  expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("Route2/5");
});
```

Also update the existing stack-layout test expectations if any assert scene positions that a re-seat now changes (none should — stack tests restack explicitly).

Heads-up: the pan-at-focus-band test exercises `useCanvasGestures`'s drag-pan path in jsdom for the first time. If it throws on `hasPointerCapture`/`setPointerCapture` (jsdom may not implement pointer capture), feature-guard `capturePointer` in `src/canvas/useCanvasGestures.ts` the same way `useSceneDrag` guards it (`typeof target.setPointerCapture === "function"` around the pair), and add that file to this task's commit.

- [ ] **Step 2: Write the failing CSS contract test**

Append to `src/styles/globalCss.test.ts`:

```ts
it("lets the dragged card track the pointer without easing", () => {
  const draggingBlock = blockFor(".scene-node-dragging {");

  expect(draggingBlock).toContain("transition: none;");
  expect(draggingBlock).toContain("z-index:");
});
```

- [ ] **Step 3: Run to verify FAIL**

Run: `npx vitest run src/App.test.tsx src/styles/globalCss.test.ts`
Expected: the new tests fail (no drag handling, no CSS block).

- [ ] **Step 4: Wire App.tsx**

1. Imports: add `routeSlotsForScenes`, `reseatScenesForOrder` to the canvasModel import (keep `moveFrameInRoute`, `removeFrameFromRoute`); remove the `routeWaypoints` import (moves to CanvasPlane); add `import type { Point } from "./canvas/viewport";`.

2. Remove the `ribbonWaypoints` memo. Add after `framedSceneIds`:

```ts
const framesBySceneId = useMemo(() => {
  return new Map(frames.map((frame) => [frame.sceneId, frame] satisfies [string, CameraFrame]));
}, [frames]);
```

3. Add the single commit path and reposition handler after `appendCurrentFrameToRoute` (replacing `moveRouteStop`):

```ts
/**
 * The one reorder path: permute the route, re-seat every routed scene onto
 * the slot matching its new index, recompute targets and frames, and keep
 * the active frame's identity. The camera never moves on a reorder.
 */
const applyRouteFrameOrder = useCallback(
  (nextRouteFrameIds: string[]) => {
    if (
      nextRouteFrameIds.length === routeFrameIds.length &&
      nextRouteFrameIds.every((frameId, index) => frameId === routeFrameIds[index])
    ) {
      return;
    }

    const sceneIdForFrame = (frameId: string) => framesById.get(frameId)?.sceneId;
    const currentSceneOrder = routeFrameIds.flatMap((frameId) => sceneIdForFrame(frameId) ?? []);
    const nextSceneOrder = nextRouteFrameIds.flatMap((frameId) => sceneIdForFrame(frameId) ?? []);
    const slots = routeSlotsForScenes({ scenes, routeSceneIds: currentSceneOrder });
    const nextScenes = reseatScenesForOrder({ scenes, slots, orderedSceneIds: nextSceneOrder });
    const nextScenesById = new Map(nextScenes.map((scene) => [scene.id, scene]));
    const size = viewportSize();

    setScenes(nextScenes);
    setCameraTargets(cameraTargetsForScenes(nextScenes, size));
    setFrames((current) => framesForScenes(current, nextScenesById, size));
    setRouteFrameIds(nextRouteFrameIds);

    const activeStopId =
      activeFrameId && nextRouteFrameIds.includes(activeFrameId)
        ? activeFrameId
        : routeFrameIds[activeRouteIndex];
    const nextActiveIndex = activeStopId ? nextRouteFrameIds.indexOf(activeStopId) : -1;

    if (nextActiveIndex >= 0) {
      setActiveRouteIndex(nextActiveIndex);
    }
  },
  [activeFrameId, activeRouteIndex, framesById, routeFrameIds, scenes],
);

const moveRouteStop = useCallback(
  (frameId: string, direction: -1 | 1) => {
    applyRouteFrameOrder(moveFrameInRoute(routeFrameIds, frameId, direction));
  },
  [applyRouteFrameOrder, routeFrameIds],
);

const applyDeckOrder = useCallback(
  (orderedSceneIds: string[]) => {
    applyRouteFrameOrder(
      orderedSceneIds.flatMap((sceneId) => framesBySceneId.get(sceneId)?.id ?? []),
    );
  },
  [applyRouteFrameOrder, framesBySceneId],
);

const repositionScene = useCallback((sceneId: string, position: Point) => {
  setScenes((current) => {
    const nextScenes = current.map((scene) =>
      scene.id === sceneId ? { ...scene, x: position.x, y: position.y } : scene,
    );
    const nextScenesById = new Map(nextScenes.map((scene) => [scene.id, scene]));
    const size = viewportSize();

    setCameraTargets(cameraTargetsForScenes(nextScenes, size));
    setFrames((frames) => framesForScenes(frames, nextScenesById, size));

    return nextScenes;
  });
}, []);
```

(`removeRouteStop` stays exactly as it is — removal cuts a link without re-seating.)

4. CanvasPlane props in the JSX — replace `routeWaypoints={ribbonWaypoints}` and `routeActiveIndex={activeRouteIndex}` with:

```tsx
frames={frames}
routeFrameIds={routeFrameIds}
activeFrameId={activeFrameId}
onDeckReorder={applyDeckOrder}
onSceneReposition={repositionScene}
```

(keep `onRouteStopSelect`.)

- [ ] **Step 5: Rework CanvasPlane.tsx**

Full replacement (the file is small):

```tsx
import { useMemo } from "react";
import type {
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import type { ViewportState } from "./viewport";
import type { Point } from "./viewport";
import type { SceneDefinition } from "../scenes/types";
import type { ViewportActions } from "./useViewportController";
import {
  previewDeckOrder,
  reseatScenesForOrder,
  routeSlotsForScenes,
  scaleBandForScale,
  type CameraFrame,
  type DeckLayoutMode,
} from "../workbench/canvasModel";
import { useCanvasGestures } from "./useCanvasGestures";
import { useSceneDrag } from "./useSceneDrag";
import { RouteRibbon } from "./RouteRibbon";
import { routeWaypoints } from "./routePath";
import { SceneRenderer } from "../renderers/SceneRenderer";

type CanvasPlaneProps = {
  scenes: SceneDefinition[];
  viewport: ViewportState;
  gestureActions: Pick<ViewportActions, "pan" | "zoom">;
  activeSceneId?: string;
  framedSceneIds?: string[];
  deckLayoutMode?: DeckLayoutMode;
  onSceneClick?: (sceneId: string) => void;
  onAttentionPointChange?: (point: { x: number; y: number }) => void;
  frames?: CameraFrame[];
  routeFrameIds?: string[];
  activeFrameId?: string;
  onRouteStopSelect?: (frameId: string) => void;
  onDeckReorder?: (orderedSceneIds: string[]) => void;
  onSceneReposition?: (sceneId: string, position: Point) => void;
};

export function CanvasPlane({
  scenes,
  viewport,
  gestureActions,
  activeSceneId,
  framedSceneIds,
  deckLayoutMode = "free",
  onSceneClick,
  onAttentionPointChange,
  frames = [],
  routeFrameIds = [],
  activeFrameId,
  onRouteStopSelect,
  onDeckReorder,
  onSceneReposition,
}: CanvasPlaneProps) {
  const gestureHandlers = useCanvasGestures(gestureActions);
  const scaleBand = scaleBandForScale(viewport.scale);
  const routedSceneIds = useMemo(() => {
    const framesById = new Map(frames.map((frame) => [frame.id, frame]));

    return routeFrameIds.flatMap((frameId) => framesById.get(frameId)?.sceneId ?? []);
  }, [frames, routeFrameIds]);

  // Card-level manipulation belongs to the zoomed-out map; zoomed in, the
  // card interior is the subject and presses pan as before.
  const isDragEnabled =
    deckLayoutMode !== "stack" && (scaleBand === "world" || scaleBand === "map");

  const sceneDrag = useSceneDrag({
    scenes,
    viewport,
    isEnabled: isDragEnabled,
    onDrop: (sceneId, position) => {
      if (routedSceneIds.includes(sceneId)) {
        const slots = routeSlotsForScenes({ scenes, routeSceneIds: routedSceneIds });

        onDeckReorder?.(previewDeckOrder({ slots, draggedSceneId: sceneId, dragPosition: position }));
        return;
      }

      onSceneReposition?.(sceneId, position);
    },
  });

  // Transient drag preview: the dragged card tracks the pointer, its
  // siblings re-seat live onto preview slots, and the ribbon threads the
  // preview order. Committed state is untouched until the drop.
  const preview = useMemo(() => {
    const drag = sceneDrag.drag;

    if (!drag) {
      return { scenes, routeFrameIds };
    }

    if (!routedSceneIds.includes(drag.sceneId)) {
      return {
        scenes: scenes.map((scene) =>
          scene.id === drag.sceneId ? { ...scene, x: drag.position.x, y: drag.position.y } : scene,
        ),
        routeFrameIds,
      };
    }

    const slots = routeSlotsForScenes({ scenes, routeSceneIds: routedSceneIds });
    const order = previewDeckOrder({
      slots,
      draggedSceneId: drag.sceneId,
      dragPosition: drag.position,
    });
    const seated = reseatScenesForOrder({ scenes, slots, orderedSceneIds: order });
    const frameIdBySceneId = new Map(frames.map((frame) => [frame.sceneId, frame.id]));

    return {
      scenes: seated.map((scene) =>
        scene.id === drag.sceneId ? { ...scene, x: drag.position.x, y: drag.position.y } : scene,
      ),
      routeFrameIds: order.flatMap((sceneId) => frameIdBySceneId.get(sceneId) ?? []),
    };
  }, [frames, routeFrameIds, routedSceneIds, sceneDrag.drag, scenes]);

  const waypoints = useMemo(() => {
    return routeWaypoints({
      frames,
      routeFrameIds: preview.routeFrameIds,
      scenes: preview.scenes,
    });
  }, [frames, preview]);

  const activeWaypointIndex = activeFrameId ? preview.routeFrameIds.indexOf(activeFrameId) : -1;

  function noteAttentionPoint(event: ReactMouseEvent<HTMLElement> | ReactPointerEvent<HTMLElement>) {
    onAttentionPointChange?.({
      x: event.clientX,
      y: event.clientY,
    });
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLElement>) {
    noteAttentionPoint(event);

    if (sceneDrag.onScenePointerDown(event)) {
      return;
    }

    gestureHandlers.onPointerDown(event);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLElement>) {
    noteAttentionPoint(event);
    sceneDrag.onPointerMove(event);
    // Unclaimed pointers still pan: the gesture hook only tracks pointers it
    // saw go down, so forwarding is safe either way.
    gestureHandlers.onPointerMove(event);
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLElement>) {
    sceneDrag.onPointerUp(event);
    gestureHandlers.onPointerUp(event);
  }

  function handlePointerCancel(event: ReactPointerEvent<HTMLElement>) {
    sceneDrag.onPointerCancel(event);
    gestureHandlers.onPointerCancel(event);
  }

  function handleClick(event: ReactMouseEvent<HTMLElement>) {
    noteAttentionPoint(event);

    if (sceneDrag.consumeClickSuppression()) {
      return;
    }

    if (!(event.target instanceof Element)) {
      return;
    }

    const sceneElement = event.target.closest<HTMLElement>("[data-scene-id]");
    const sceneId = sceneElement?.dataset.sceneId;

    if (sceneId) {
      onSceneClick?.(sceneId);
    }
  }

  return (
    <section
      className="canvas-shell"
      aria-label="Infinite canvas"
      onWheel={gestureHandlers.onWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onMouseMove={noteAttentionPoint}
      onClick={handleClick}
    >
      <div
        className="canvas-plane"
        style={{
          transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.scale})`,
        } as CSSProperties}
      >
        {/* Under the scene cards: long path crossings hide beneath scenes and
            emerge between them. Stacked scenes make the path meaningless. */}
        {deckLayoutMode !== "stack" && waypoints.length > 0 ? (
          <RouteRibbon
            waypoints={waypoints}
            activeIndex={activeWaypointIndex}
            scale={viewport.scale}
            animateChanges={!sceneDrag.drag}
            onWaypointClick={onRouteStopSelect}
          />
        ) : null}
        <SceneRenderer
          scenes={preview.scenes}
          activeSceneId={activeSceneId}
          framedSceneIds={framedSceneIds}
          deckLayoutMode={deckLayoutMode}
          draggingSceneId={sceneDrag.drag?.sceneId}
        />
      </div>
    </section>
  );
}
```

Note the handler spread change: the previous `{...gestureHandlers}` is replaced by explicit handlers so the drag hook arbitrates pointer-down. `RouteRibbon`'s `activeIndex` may be `-1` (no routed active frame) — `stopStatus` already renders everything as `upcoming` in that case.

- [ ] **Step 6: Thread `draggingSceneId` through the renderers**

`src/renderers/SceneRenderer.tsx` — add `draggingSceneId?: string` to the props type, destructure it, and pass it to `DomSceneRenderer`.

`src/renderers/DomSceneRenderer.tsx` — add `draggingSceneId?: string` to the props type and destructuring; in the map, extend the class and zIndex:

```tsx
const isDragging = scene.id === draggingSceneId;
```

```tsx
className={`scene-node${isActive ? " scene-node-active" : ""}${
  isFramed ? " scene-node-framed" : ""
}${isDragging ? " scene-node-dragging" : ""}${deckLayoutClass}`}
```

and in `style`:

```tsx
zIndex: isDragging ? scenes.length + 1 : deckLayoutMode === "stack" ? scenes.length - stackDepth : undefined,
```

- [ ] **Step 7: Add the dragging CSS**

In `src/styles/global.css`, after the `.scene-node` block:

```css
.scene-node-dragging {
  transition: none;
  z-index: 40;
  cursor: grabbing;
}

.scene-node-dragging .scene {
  border-color: rgba(41, 98, 255, 0.5);
  box-shadow: var(--shuttle-elevation-floating);
}
```

- [ ] **Step 8: Run the new tests, then the full gate**

Run: `npx vitest run src/App.test.tsx src/styles/globalCss.test.ts src/canvas/useSceneDrag.test.tsx`
Expected: PASS.

Run: `npx tsc -b && npx vitest run`
Expected: clean, full suite green.

- [ ] **Step 9: Commit**

```bash
git add src/App.tsx src/App.test.tsx src/canvas/CanvasPlane.tsx src/renderers/SceneRenderer.tsx src/renderers/DomSceneRenderer.tsx src/styles/global.css src/styles/globalCss.test.ts
git commit -m "feat: drag a card on the map to reorder and re-seat the deck"
```

---

### Task 6: Language and roadmap

**Files:**
- Modify: `docs/canvas-language.md`, `docs/roadmap.md`

- [ ] **Step 1: Update the canvas language**

In Spatial Terms, delete the `Presenter Rail` line and reword the ribbon:

```markdown
- `Route Ribbon` - the route's live connective tissue on the canvas: a smooth thread through numbered stop markers berthed under each routed scene, re-threading as cards shuffle.
- `Slot` - a stable canvas position in a deck's constellation, occupied by whichever scene holds that route index.
```

In pilot actions, delete the rail-based lines and replace with:

```markdown
- `Jump to Route Stop` - click a route ribbon marker to fly to that stop.
- `Reorder Deck` - drag a scene card between two others on the zoomed-out map; the route, every card, and the ribbon re-seat together (also `[` / `]` and the palette).
- `Remove Route Stop` - drop a stop from the route via the palette; its ribbon link cuts.
```

- [ ] **Step 2: Update the roadmap Now bullet**

Replace the route-ribbon bullet in `docs/roadmap.md` `## Now` with:

```markdown
- The deck is reordered by direct manipulation: drag a scene card on the zoomed-out map (world/map bands) and the route, the cards, and the route ribbon re-seat together over a stable slot constellation; the ribbon threads the shuffle live and tweens with the card glide on commit. `[` / `]` and the palette reorder through the same path; unrouted scenes drag as free repositioning. The presenter rail was removed as UI clutter. See [specs/2026-07-08-drag-reorder-route-thread-design.md](specs/2026-07-08-drag-reorder-route-thread-design.md).
```

- [ ] **Step 3: Full gate and commit**

```bash
npx tsc -b && npx vitest run
git add docs/canvas-language.md docs/roadmap.md
git commit -m "docs: reorder-by-drag replaces the rail in the canvas language"
```

---

## Verification (after all tasks)

1. Start the preview (`shuttle-dev`, port 5189), `?deck=demo`, press `O`.
2. Drag the "Field" card between "Compounding" and "Explorable data": siblings glide aside mid-drag, the thread stretches and re-links, drop seats everything; counter and markers renumber.
3. Release and immediately watch the thread glide with the cards (no snap).
4. `[` / `]`: cards swap slots with the same glide.
5. Palette → "Remove stop from route": link cuts instantly, cards stay.
6. Zoom to focus band: card press pans; zoom out: card press drags.
7. `S` stack: no dragging, no ribbon; arrows still walk the new order.
8. Reduced motion (emulate): drop snaps in one step.
9. Fresh session console: clean.
