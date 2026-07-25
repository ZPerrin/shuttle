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
import {
  absoluteZoomPercent,
  clampDiagramView,
  continuityView,
  fitWorld,
  parseSvgSize,
  type WorldFit,
} from "./fitWorld";
import { useDrilldown } from "./drilldownContext";
import {
  attachPinchGestures,
  isZoomWheel,
  pixelDelta,
  zoomFactorForDelta,
} from "../canvas/wheelGesture";
import { ViewControlsIsland } from "./ViewControlsIsland";
import type { SlideDefinition } from "./types";
import type { DrawingHandoff, EditorControls, SaveState } from "../drawing/DrawingSurface";
import "./DiagramSlide.css";

type DiagramSlideProps = {
  /** Committed, stamped deck.drawing.svg markup. */
  svgMarkup: string;
  /** Unused by this component (P6 defect 4: bound-id resolution moved
   *  host-side, since a binding may name a slide in another deck entirely,
   *  which this deck-local list cannot see — see `DrilldownContext`). Kept
   *  in the type so existing callers passing their deck's slide list don't
   *  need to change. */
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
export function DiagramSlide({ svgMarkup, title, deckId }: DiagramSlideProps) {
  // Live-session override set by a Done handoff from the author surface: the
  // stamped svg it just committed, rendered immediately instead of waiting
  // for a fresh navigation to recompose the registry from disk (see the
  // Author exit handler below).
  const [svgOverride, setSvgOverride] = useState<string | null>(null);
  const activeSvg = svgOverride ?? svgMarkup;
  const world = useMemo(() => parseSvgSize(activeSvg), [activeSvg]);
  const { startRun } = useDrilldown();
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const [fit, setFit] = useState<WorldFit>({ scale: 1, left: 0, top: 0, ...world });
  const [authoring, setAuthoring] = useState(false);
  // Snapshot of the viewport anchor at the moment Author is clicked, so the
  // author surface can open already looking at what the preview was looking
  // at — the entry-side mirror of the Done handoff's exit anchor.
  const [authorAnchor, setAuthorAnchor] = useState<
    { x: number; y: number; zoom: number } | undefined
  >();
  // The slide owns the bottom-left chrome permanently — it never remounts
  // across an Author/Preview flip (that unmount/remount was the flicker).
  // While authoring, these three proxy to whichever DrawingSurface instance
  // is currently registered via onControls; while previewing, the view
  // controls read `view`/`fit` directly instead (see the island wiring
  // below).
  const editorControls = useRef<EditorControls | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [editorZoomPercent, setEditorZoomPercent] = useState(100);
  // Slide-local light/dark, independent of shuttle's global theme.
  const [diagramTheme, setDiagramTheme] = useState<"dark" | "light">("dark");
  const canvasRef = useRef<HTMLDivElement>(null);
  const drag = useRef<
    { pointerId: number; x: number; y: number; viewX: number; viewY: number; scaleFactor: number } | null
  >(null);
  // Set when a pan gesture moves past the click-noise threshold; consumed by
  // the very next click so its release doesn't drill down or bubble to the
  // canvas's click-to-present.
  const suppressClick = useRef(false);

  // A zoom gesture moves shapes past a stationary cursor, so :hover flickers
  // across bound groups and their filter/transform transitions thrash — see
  // the `.is-gesturing` block in DiagramSlide.css for why that reads as a
  // stepping zoom in WebKit. This flag freezes the affordance for the gesture
  // and releases it shortly after the last event.
  const [gesturing, setGesturing] = useState(false);
  const gestureIdle = useRef<number | undefined>(undefined);

  const markGesturing = () => {
    setGesturing(true);
    window.clearTimeout(gestureIdle.current);
    gestureIdle.current = window.setTimeout(() => setGesturing(false), 180);
  };

  useEffect(() => () => window.clearTimeout(gestureIdle.current), []);

  const clampScale = (scale: number) => clampDiagramView(scale, fit.scale);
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

  // svg coords of the current viewport center + absolute zoom — mirror of
  // the exit anchor DrawingSurface's save() computes, so a click into
  // Author opens looking at what the preview was just looking at.
  const enterAnchor = () => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const total = fit.scale * view.scale;
    if (total <= 0) return undefined;
    return {
      x: (canvas.clientWidth / 2 - fit.left - view.x) / total,
      y: (canvas.clientHeight / 2 - fit.top - view.y) / total,
      zoom: total,
    };
  };

  const openDrilldown = (group: Element) => {
    // `data-bound-slides` is the shipped carrier and its parsing stays here;
    // resolving those ids to slides does not — a bound id may name a slide
    // in another deck entirely (P6 cross-deck drill-down), which this deck's
    // own `slides` prop cannot see. The host resolves against the real
    // census instead (see `DrilldownContext`) and drops whatever doesn't
    // exist there.
    const boundIds = (group.getAttribute("data-bound-slides") ?? "").split(" ").filter(Boolean);
    if (boundIds.length === 0) return;
    startRun(boundIds);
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

  /**
   * Zoom by a multiplier anchored at a client point — the one place the
   * anchoring math lives, so a wheel pinch and a WebKit gesture cannot drift
   * apart. `bounds` is screen space (any ancestor canvas-zoom transform
   * affects it) while fit/view are layout space, hence the scale factor.
   */
  const zoomAtClientPoint = (factor: number, clientX: number, clientY: number) => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    markGesturing();

    const bounds = canvas.getBoundingClientRect();
    const scaleFactor = canvas.clientWidth > 0 ? bounds.width / canvas.clientWidth : 1;
    const cursorX = (clientX - bounds.left) / scaleFactor;
    const cursorY = (clientY - bounds.top) / scaleFactor;

    setView((current) => {
      const nextScale = clampScale(current.scale * factor);
      const ratio = nextScale / current.scale;

      return {
        scale: nextScale,
        x: cursorX - fit.left - (cursorX - fit.left - current.x) * ratio,
        y: cursorY - fit.top - (cursorY - fit.top - current.y) * ratio,
      };
    });
  };

  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    const canvas = event.currentTarget;
    const bounds = canvas.getBoundingClientRect();
    // bounds is screen space (affected by any ancestor canvas-zoom CSS
    // transform); fit/view live in layout space (canvas.clientWidth). Divide
    // by the live scale factor to stay in the diagram's own coordinates at
    // any canvas zoom level.
    const scaleFactor = canvas.clientWidth > 0 ? bounds.width / canvas.clientWidth : 1;

    // Same vocabulary as the canvas scene (see canvas/wheelGesture): a pinch
    // arrives as ctrl+wheel and zooms, everything else is a scroll and pans.
    if (isZoomWheel(event)) {
      // A pinch says "magnify what is under my cursor", so the diagram always
      // claims it — at fit scale it is the only way in.
      event.preventDefault();
      event.stopPropagation();
      zoomAtClientPoint(
        zoomFactorForDelta(pixelDelta(event.deltaY, event.deltaMode)),
        event.clientX,
        event.clientY,
      );
      return;
    }

    // The diagram owns every scroll, at any zoom. An earlier cut let one
    // through while sitting at fit, so a two-finger pan across the canvas
    // wouldn't snag on a diagram card — but fit is where every fresh load
    // starts, so panning the diagram appeared broken until you had pinched
    // first. A predictable surface beats a clever one.
    event.preventDefault();
    event.stopPropagation();
    setView((current) => ({
      ...current,
      x: current.x - pixelDelta(event.deltaX, event.deltaMode) / scaleFactor,
      y: current.y - pixelDelta(event.deltaY, event.deltaMode) / scaleFactor,
    }));
  };

  const onPanStart = (event: PointerEvent<HTMLDivElement>) => {
    // A drawn hotspot click must stay a click: pointer capture would retarget
    // the ensuing click to this canvas div and the drill-down would never fire
    // (the ArchitectureSlide button exemption, ported to bound groups).
    if ((event.target as Element).closest("[data-bound-slides]")) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const canvas = event.currentTarget;
    const bounds = canvas.getBoundingClientRect();
    const scaleFactor = canvas.clientWidth > 0 ? bounds.width / canvas.clientWidth : 1;
    drag.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      viewX: view.x,
      viewY: view.y,
      scaleFactor,
    };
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
    // event.clientX/Y deltas are screen space; divide by the scale factor
    // captured at pan start to convert into fit/view's layout space so pan
    // speed stays 1:1 with the cursor under any canvas zoom.
    setView((current) => ({
      ...current,
      x: origin.viewX + (event.clientX - origin.x) / origin.scaleFactor,
      y: origin.viewY + (event.clientY - origin.y) / origin.scaleFactor,
    }));
  };

  const onPanEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current || drag.current.pointerId !== event.pointerId) return;
    drag.current = null;
    event.currentTarget.classList.remove("is-panning");
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };

  // The gesture listener registers once; read the zoom through a ref so it
  // always calls the current closure — `fit` changes on every resize.
  const zoomAtClientPointRef = useRef(zoomAtClientPoint);
  zoomAtClientPointRef.current = zoomAtClientPoint;

  // React delegates `onWheel` through a root listener it registers as
  // PASSIVE, where preventDefault is a silent no-op — so the browser keeps
  // its own pinch handling and takes the gesture away mid-zoom: page zoom in
  // Chrome, the tab overview in Safari. The diagram's own zoom then appears
  // to stall wherever the browser grabbed it, which reads as a cap rather
  // than as the browser winning. One non-passive listener is what actually
  // claims the gesture; the React handler above still does the work.
  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    // Typed as Event, not WheelEvent: React's WheelEvent shadows the DOM one
    // in this module, and preventDefault is all this listener needs.
    const claimWheel = (event: Event) => event.preventDefault();

    canvas.addEventListener("wheel", claimWheel, { passive: false });

    // Safari's own pinch events, which must be both claimed and driven — see
    // attachPinchGestures. They run ALONGSIDE the wheel handler above, never
    // instead of it: standing the wheel down mid-gesture is what made this
    // surface step while the canvas stayed smooth.
    const releasePinch = attachPinchGestures(canvas, (factor, point) =>
      zoomAtClientPointRef.current(factor, point.x, point.y),
    );

    return () => {
      canvas.removeEventListener("wheel", claimWheel);
      releasePinch();
    };
  }, []);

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
        className={gesturing ? "diagram-slide-canvas is-gesturing" : "diagram-slide-canvas"}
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
      {/* Persistent bottom-left chrome: neither island unmounts across an
          Author/Preview flip — only DrawingSurface itself (heavy, behind
          Suspense) does. keepLocal on the wrapper covers both islands so
          the canvas-scene's click-to-present never fires from in here. */}
      <div className="diagram-slide-islands" onPointerDown={keepLocal} onClick={keepLocal}>
        <ViewControlsIsland
          zoomPercent={authoring ? editorZoomPercent : absoluteZoomPercent(fit.scale, view.scale)}
          theme={diagramTheme}
          onZoomOut={() => (authoring ? editorControls.current?.zoomOut() : zoomAtCenter(0.8))}
          onZoomIn={() => (authoring ? editorControls.current?.zoomIn() : zoomAtCenter(1.25))}
          onReset={() => (authoring ? editorControls.current?.reset() : resetView())}
          onToggleTheme={() => {
            const next = diagramTheme === "dark" ? "light" : "dark";
            setDiagramTheme(next);
            if (authoring) editorControls.current?.setTheme(next);
          }}
        />
        {AuthorSurface !== null && deckId && (
          <div className="diagram-slide-view-controls diagram-slide-mode-island" data-theme={diagramTheme}>
            <button
              onClick={() => {
                if (authoring) {
                  void editorControls.current?.done();
                } else {
                  setAuthorAnchor(enterAnchor());
                  setAuthoring(true);
                }
              }}
              aria-label={authoring ? "Preview this diagram" : "Author this diagram"}
            >
              {authoring ? "Preview" : "✎ Author"}
            </button>
            {authoring && (
              <button
                onClick={() => editorControls.current?.toggleBindings()}
                aria-label="Slide bindings"
              >
                Bindings
              </button>
            )}
            {authoring && saveState !== "idle" && (
              <span
                className={`drawing-surface-savestate${
                  saveState === "saved"
                    ? " drawing-surface-ok"
                    : saveState === "error"
                      ? " drawing-surface-err"
                      : ""
                }`}
              >
                {saveState === "saving" ? "Saving…" : saveState === "saved" ? "Committed ✓" : "Save failed"}
              </span>
            )}
          </div>
        )}
      </div>
      {AuthorSurface !== null && deckId && authoring && (
        <Suspense fallback={null}>
          <AuthorSurface
            deckId={deckId}
            initialTheme={diagramTheme}
            initialAnchor={authorAnchor}
            onControls={(controls) => {
              editorControls.current = controls;
            }}
            onZoomPercent={setEditorZoomPercent}
            onSaveState={setSaveState}
            onExit={(handoff: DrawingHandoff | null) => {
              setAuthoring(false);
              setSaveState("idle");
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
    </div>
  );
}
