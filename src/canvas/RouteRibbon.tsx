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
