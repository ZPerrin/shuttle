import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { routeBounds, routePathD, type RouteWaypoint } from "./routePath";

type RouteRibbonProps = {
  waypoints: RouteWaypoint[];
  activeIndex: number;
  scale: number;
  onWaypointClick?: (frameId: string) => void;
  animateChanges?: boolean;
};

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

export function RouteRibbon({
  waypoints,
  activeIndex,
  scale,
  onWaypointClick,
  animateChanges = true,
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

    // Also skip when nothing moved (mount, unrelated re-render): a no-op tween
    // would still queue animation frames.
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

  const strokeWidth = Math.min(STROKE_SCREEN_PX / scale, STROKE_MAX_CANVAS_PX);
  const markerRadius = Math.min(MARKER_SCREEN_PX / scale, MARKER_MAX_CANVAS_PX);
  const numberSize = Math.min(NUMBER_SCREEN_PX / scale, NUMBER_MAX_CANVAS_PX);
  const localPoints = displayWaypoints.map((waypoint) => ({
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
      {displayWaypoints.map((waypoint, index) => {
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
