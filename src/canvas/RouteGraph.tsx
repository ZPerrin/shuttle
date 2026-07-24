import { useEffect, useRef, useState } from "react";
import {
  chainEdges,
  graphBounds,
  type ChainNode,
} from "./chainGeometry";
import { reducedMotionActive } from "./motion";
import { tokens } from "../styles/tokens";

type GhostSlot = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type RouteGraphProps = {
  nodes: ChainNode[];
  scale: number;
  activeSlideId?: string;
  animateChanges?: boolean;
  draggedSlideId?: string;
  tension?: number;
  formingSlideId?: string;
  ghostSlot?: GhostSlot | null;
};

// Ink counter-scales against the viewport, as the ribbon's did.
const STROKE_SCREEN_PX = 2.5;
const STROKE_MAX_CANVAS_PX = 12;
const GRAPH_MARGIN = 160;
// The card layout glide — parsed from the motion token that also drives the
// slide cards' --shuttle-motion-glide-duration, so the two cannot drift apart.
const TWEEN_MS = parseFloat(tokens.motion.glideDuration);
// The ghost slot's corner radius, parsed from the same slide-radius token the
// cards themselves round to, so the ghost can't drift from the card shape.
const GHOST_SLOT_RADIUS = parseFloat(tokens.radius.slide);
const BURST_MS = 350;
const BURST_DOTS = 8;
const BURST_RADIUS_SCREEN_PX = 90;
const BURST_DOT_SCREEN_PX = 5;

function easeSmooth(t: number): number {
  return 1 - (1 - t) ** 3;
}

function sameSlideIds(first: ChainNode[], second: ChainNode[]): boolean {
  if (first.length !== second.length) {
    return false;
  }

  const ids = new Set(first.map((node) => node.slideId));

  return second.every((node) => ids.has(node.slideId));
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
  activeSlideId,
  animateChanges = true,
  draggedSlideId,
  tension = 0,
  formingSlideId,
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
    const from = new Map(previous.map((node) => [node.slideId, node]));
    const reduced = reducedMotionActive();

    if (!sameSlideIds(previous, nodes)) {
      // A cut or a join: links change instantly, marked by a burst at the
      // changed card's center (severance and rejoining both read as events).
      setDisplayNodes(nodes);

      if (!reduced && previous.length > 0) {
        const previousIds = new Set(previous.map((node) => node.slideId));
        const nextIds = new Set(nodes.map((node) => node.slideId));
        const joined = nodes.find((node) => !previousIds.has(node.slideId));
        const cut = previous.find((node) => !nextIds.has(node.slideId));
        const at = joined ?? cut;

        if (at) {
          startBurst(centerOf(at));
        }
      }
      return;
    }

    const coordinatesChanged = nodes.some((node) => {
      const origin = from.get(node.slideId);

      return !origin || origin.x !== node.x || origin.y !== node.y;
    });

    if (!animateChanges || reduced || document.visibilityState === "hidden" || !coordinatesChanged) {
      setDisplayNodes(nodes);
      return;
    }

    const startedAt = performance.now();

    function step(timestamp: number) {
      const progress = Math.min(1, (timestamp - startedAt) / TWEEN_MS);
      const eased = easeSmooth(progress);

      setDisplayNodes(
        nodes.map((node) => {
          const origin = from.get(node.slideId) ?? node;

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
  const displayNodesById = new Map(displayNodes.map((node) => [node.slideId, node]));
  // Pairing follows the authoritative route order; only coordinates may lag
  // behind through the tween, so a stalled frame can never redraw old links.
  const edges = chainEdges({
    nodes: nodes.map((node) => displayNodesById.get(node.slideId) ?? node),
  });
  const activeIndex = activeSlideId
    ? nodes.findIndex((node) => node.slideId === activeSlideId)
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
      {ghostSlot ? (
        <rect
          className="route-graph-ghost"
          x={ghostSlot.x - bounds.x}
          y={ghostSlot.y - bounds.y}
          width={ghostSlot.width}
          height={ghostSlot.height}
          rx={GHOST_SLOT_RADIUS}
          strokeWidth={strokeWidth}
        />
      ) : null}
      {edges.map((edge, index) => {
        const touchesDragged =
          draggedSlideId !== undefined &&
          (edge.fromSlideId === draggedSlideId || edge.toSlideId === draggedSlideId);
        const strain = touchesDragged ? Math.max(0, Math.min(1, tension)) : 0;
        const forming =
          formingSlideId !== undefined &&
          (edge.fromSlideId === formingSlideId || edge.toSlideId === formingSlideId);

        return (
          <path
            key={`${edge.fromSlideId}->${edge.toSlideId}`}
            className="route-graph-edge"
            data-edge-from={edge.fromSlideId}
            data-edge-to={edge.toSlideId}
            data-edge-status={edgeStatus(index)}
            data-edge-forming={forming ? "true" : undefined}
            d={`M ${edge.x1 - bounds.x} ${edge.y1 - bounds.y} L ${edge.x2 - bounds.x} ${edge.y2 - bounds.y}`}
            strokeWidth={strokeWidth}
            strokeDasharray={`${strokeWidth * 3} ${strokeWidth * 2.2 * (1 + strain * 2)}`}
            opacity={1 - strain * 0.8}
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
