import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type WheelEvent,
} from "react";
import { continuityView, fitWorld, parseSvgSize, type WorldFit } from "./fitWorld";
import { DrilldownModal } from "./DrilldownModal";
import type { SlideDefinition } from "./types";
import type { DrawingHandoff } from "../drawing/DrawingSurface";
import "./DiagramSlide.css";

type DiagramSlideProps = {
  /** Committed, stamped deck.drawing.svg markup. */
  svgMarkup: string;
  /** The deck's slides; bound slide ids resolve against these. */
  slides: SlideDefinition[];
  title?: string;
  /** Enables the dev-only author toggle; the deck whose drawing this slide renders. */
  deckId?: string;
};

const keepLocal = (event: { stopPropagation(): void }) => event.stopPropagation();

// Dev-only author toggle. The DEV ternary folds to null in production builds,
// dropping the dynamic import (and Excalidraw) from every artifact.
const AuthorSurface = import.meta.env.DEV
  ? lazy(() =>
      import("../drawing/DrawingSurface").then((module) => ({
        default: module.DrawingSurface,
      })),
    )
  : null;

/**
 * The shipped face of a deck drawing: inline stamped SVG, pan/zoom, and
 * delegated drill-down clicks on [data-bound-slides] groups. The hotspots
 * ARE the drawn shapes — no overlay to drift.
 */
export function DiagramSlide({ svgMarkup, slides, title, deckId }: DiagramSlideProps) {
  // Live-session override set by a Done handoff from the author surface: the
  // stamped svg it just committed, rendered immediately instead of waiting
  // for a fresh navigation to recompose the registry from disk (see the
  // Author exit handler below).
  const [svgOverride, setSvgOverride] = useState<string | null>(null);
  const activeSvg = svgOverride ?? svgMarkup;
  const world = useMemo(() => parseSvgSize(activeSvg), [activeSvg]);
  const [open, setOpen] = useState<{ label: string; slides: SlideDefinition[] } | null>(null);
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const [fit, setFit] = useState<WorldFit>({ scale: 1, left: 0, top: 0, ...world });
  const [authoring, setAuthoring] = useState(false);
  // Slide-local light/dark, independent of shuttle's global theme.
  const [diagramTheme, setDiagramTheme] = useState<"dark" | "light">("dark");
  const canvasRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; x: number; y: number; viewX: number; viewY: number } | null>(null);
  // Set when a pan gesture moves past the click-noise threshold; consumed by
  // the very next click so its release doesn't drill down or bubble to the
  // canvas's click-to-present.
  const suppressClick = useRef(false);

  const slidesById = useMemo(
    () => new Map(slides.map((slide) => [slide.id, slide])),
    [slides],
  );

  const clampScale = (scale: number) => Math.min(2.5, Math.max(0.55, scale));
  const resetView = () => setView({ x: 0, y: 0, scale: 1 });
  const zoomAtCenter = (factor: number) =>
    setView((current) => {
      const nextScale = clampScale(current.scale * factor);
      const ratio = nextScale / current.scale;
      const centerX = fit.width / 2;
      const centerY = fit.height / 2;
      return {
        scale: nextScale,
        x: centerX - fit.left - (centerX - fit.left - current.x) * ratio,
        y: centerY - fit.top - (centerY - fit.top - current.y) * ratio,
      };
    });

  const openDrilldown = (group: Element) => {
    const boundIds = (group.getAttribute("data-bound-slides") ?? "").split(" ").filter(Boolean);
    const boundSlides = boundIds
      .map((id) => slidesById.get(id))
      .filter((slide): slide is SlideDefinition => slide !== undefined);
    if (boundSlides.length === 0) return;
    setOpen({ label: title ?? "Detail", slides: boundSlides });
  };

  const onCanvasClick = (event: MouseEvent<HTMLDivElement>) => {
    if (suppressClick.current) {
      // A pan just ended; its release click must neither drill down nor
      // bubble to the canvas's click-to-present.
      suppressClick.current = false;
      keepLocal(event);
      return;
    }
    const group = (event.target as Element).closest("[data-bound-slides]");
    if (!group) {
      // Background clicks bubble: the canvas scene presents the slide,
      // exactly like every other deck's card.
      return;
    }
    keepLocal(event);
    openDrilldown(group);
  };

  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const bounds = event.currentTarget.getBoundingClientRect();
    const cursorX = event.clientX - bounds.left;
    const cursorY = event.clientY - bounds.top;
    setView((current) => {
      const nextScale = clampScale(current.scale * Math.exp(-event.deltaY * 0.0015));
      const ratio = nextScale / current.scale;
      return {
        scale: nextScale,
        x: cursorX - fit.left - (cursorX - fit.left - current.x) * ratio,
        y: cursorY - fit.top - (cursorY - fit.top - current.y) * ratio,
      };
    });
  };

  const onPanStart = (event: PointerEvent<HTMLDivElement>) => {
    // A drawn hotspot click must stay a click: pointer capture would retarget
    // the ensuing click to this canvas div and the drill-down would never fire
    // (the ArchitectureSlide button exemption, ported to bound groups).
    if ((event.target as Element).closest("[data-bound-slides]")) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, viewX: view.x, viewY: view.y };
    suppressClick.current = false;
    event.currentTarget.classList.add("is-panning");
  };

  const onPanMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current || drag.current.pointerId !== event.pointerId) return;
    event.stopPropagation();
    const origin = drag.current;
    if (Math.abs(event.clientX - origin.x) + Math.abs(event.clientY - origin.y) > 4) {
      suppressClick.current = true;
    }
    setView((current) => ({
      ...current,
      x: origin.viewX + event.clientX - origin.x,
      y: origin.viewY + event.clientY - origin.y,
    }));
  };

  const onPanEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current || drag.current.pointerId !== event.pointerId) return;
    drag.current = null;
    event.currentTarget.classList.remove("is-panning");
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const updateFit = () => setFit(fitWorld(world, canvas.clientWidth, canvas.clientHeight));
    updateFit();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateFit);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [world]);

  return (
    <div className="diagram-slide" data-diagram-theme={diagramTheme}>
      <div
        ref={canvasRef}
        className="diagram-slide-canvas"
        aria-label={title ?? "Interactive diagram"}
        onClick={onCanvasClick}
        onWheel={onWheel}
        onPointerDown={onPanStart}
        onPointerMove={onPanMove}
        onPointerUp={onPanEnd}
        onPointerCancel={onPanEnd}
      >
        <div
          className="diagram-slide-world"
          style={{
            width: world.width,
            height: world.height,
            transform: `translate(${fit.left + view.x}px, ${fit.top + view.y}px) scale(${fit.scale * view.scale})`,
          }}
          // Committed sidecar authored through our own dev surface — trusted content.
          dangerouslySetInnerHTML={{ __html: activeSvg }}
        />
      </div>
      <div className="diagram-slide-hints" aria-hidden="true">
        <span>Drag to move · scroll to zoom</span>
        <span>Click a drawn box to go deeper</span>
      </div>
      <div
        className="diagram-slide-view-controls"
        aria-label="Diagram view controls"
        onPointerDown={keepLocal}
        onClick={keepLocal}
      >
        <button onClick={() => zoomAtCenter(0.8)} aria-label="Zoom out">−</button>
        <button className="diagram-slide-zoom-readout" onClick={resetView} aria-label="Reset diagram view">
          {Math.round(view.scale * 100)}%
        </button>
        <button onClick={() => zoomAtCenter(1.25)} aria-label="Zoom in">+</button>
        <button
          className="diagram-slide-theme-toggle"
          onClick={() => setDiagramTheme((current) => (current === "dark" ? "light" : "dark"))}
          aria-label={`Switch diagram to ${diagramTheme === "dark" ? "light" : "dark"} theme`}
          aria-pressed={diagramTheme === "light"}
        >
          {diagramTheme === "dark" ? "☼" : "◐"}
        </button>
      </div>
      {AuthorSurface !== null && deckId && !authoring && (
        <button
          className="diagram-slide-author-toggle"
          onClick={(event) => {
            event.stopPropagation();
            setAuthoring(true);
          }}
          onPointerDown={keepLocal}
          aria-label="Author this diagram"
        >
          ✎ Author
        </button>
      )}
      {AuthorSurface !== null && deckId && authoring && (
        <Suspense fallback={null}>
          <AuthorSurface
            deckId={deckId}
            initialTheme={diagramTheme}
            onExit={(handoff: DrawingHandoff | null) => {
              setAuthoring(false);
              if (!handoff) return;
              // The stale module graph is acceptable: the NEXT full
              // navigation recomposes the registry from the committed
              // sidecars on disk. This override only carries the live
              // session across Done, so no reload is needed here.
              setSvgOverride(handoff.svg);
              setDiagramTheme(handoff.theme);
              const canvas = canvasRef.current;
              if (!canvas) return;
              const newWorld = parseSvgSize(handoff.svg);
              const newFit = fitWorld(newWorld, canvas.clientWidth, canvas.clientHeight);
              setFit(newFit);
              setView(continuityView(newFit, canvas.clientWidth, canvas.clientHeight, handoff.anchor));
            }}
          />
        </Suspense>
      )}
      {open && (
        <DrilldownModal slides={open.slides} label={open.label} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}
