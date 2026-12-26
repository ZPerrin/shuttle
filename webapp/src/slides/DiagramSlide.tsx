import {
  lazy,
  Suspense,
  useCallback,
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
  isCanvasZoomWheel,
  pixelDelta,
  zoomFactorForDelta,
} from "../canvas/wheelGesture";
import { ViewControlsIsland } from "./ViewControlsIsland";
import type { SlideDefinition } from "./types";
import type { DrawingHandoff, EditorControls, SaveState } from "../drawing/DrawingSurface";
import { useCommittedDiagramSvg } from "./committedDiagramSvg";
import { isTextEntryTarget } from "../lib/dom";
import { useSlideLifecycle, type SlideScene } from "./slideLifecycle";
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
const COORDINATE_HOVER_CLASS = "is-coordinate-hovered";

/**
 * CanvasScene can keep a diagram mounted while PresentationScene mounts the
 * same slide again. Lifecycle ownership chooses the scene that may register
 * hotkeys; within an active canvas scene, current-card arbitration still
 * chooses one diagram. A lone standalone DiagramSlide remains
 * keyboard-operable through the lifecycle hook's active unmanaged default.
 */
function ownsAuthoringShortcuts(root: HTMLDivElement, scene: SlideScene): boolean {
  if (scene === "presentation") {
    return true;
  }
  if (root.closest('.slide-node[data-active="true"]')) {
    return true;
  }

  return document.querySelectorAll(".diagram-slide").length === 1;
}

type DiagramView = { x: number; y: number; scale: number };

/**
 * Invert the exact camera transform DiagramSlide writes onto its world.
 * Keeping this math local avoids WebKit's getScreenCTM disagreement with a
 * CSS-transformed HTML ancestor after the diagram has panned or zoomed.
 */
export function diagramPointFromClient(
  canvas: Pick<HTMLDivElement, "clientWidth" | "getBoundingClientRect">,
  fit: WorldFit,
  view: DiagramView,
  clientX: number,
  clientY: number,
): { x: number; y: number } | null {
  const bounds = canvas.getBoundingClientRect();
  const ancestorScale = canvas.clientWidth > 0 ? bounds.width / canvas.clientWidth : 1;
  const worldScale = fit.scale * view.scale;
  if (
    !Number.isFinite(ancestorScale) ||
    ancestorScale <= 0 ||
    !Number.isFinite(worldScale) ||
    worldScale <= 0
  ) {
    return null;
  }

  const layoutX = (clientX - bounds.left) / ancestorScale;
  const layoutY = (clientY - bounds.top) / ancestorScale;
  return {
    x: (layoutX - fit.left - view.x) / worldScale,
    y: (layoutY - fit.top - view.y) / worldScale,
  };
}

/**
 * Resolve a stamped hit rectangle without giving the SVG subtree pointer
 * ownership. Shuttle first removes its HTML/CSS camera, then `getCTM` keeps
 * SVG-local rotated/scaled groups exact. The bounds fallback covers test
 * DOMs and older engines without SVG matrix geometry.
 */
function boundGroupAtClientPoint(
  canvas: HTMLDivElement,
  fit: WorldFit,
  view: DiagramView,
  clientX: number,
  clientY: number,
): Element | null {
  const diagramPoint = diagramPointFromClient(canvas, fit, view, clientX, clientY);
  const groups = Array.from(
    canvas.querySelectorAll<SVGGElement>("[data-bound-slides]"),
  ).reverse();

  for (const group of groups) {
    const hitSurface = group.querySelector<SVGGraphicsElement>("[data-hit-surface]");
    if (!hitSurface) continue;

    const getCtm = hitSurface.getCTM;
    const matrix = typeof getCtm === "function" ? getCtm.call(hitSurface) : null;

    if (matrix && diagramPoint) {
      const determinant = matrix.a * matrix.d - matrix.b * matrix.c;
      if (Number.isFinite(determinant) && Math.abs(determinant) > Number.EPSILON) {
        const translatedX = diagramPoint.x - matrix.e;
        const translatedY = diagramPoint.y - matrix.f;
        const point = {
          x: (matrix.d * translatedX - matrix.c * translatedY) / determinant,
          y: (-matrix.b * translatedX + matrix.a * translatedY) / determinant,
        };
        const x = Number(hitSurface.getAttribute("x") ?? 0);
        const y = Number(hitSurface.getAttribute("y") ?? 0);
        const width = Number(hitSurface.getAttribute("width"));
        const height = Number(hitSurface.getAttribute("height"));

        if (
          Number.isFinite(width) &&
          Number.isFinite(height) &&
          point.x >= x &&
          point.x <= x + width &&
          point.y >= y &&
          point.y <= y + height
        ) {
          return group;
        }
        continue;
      }
    }

    const bounds = hitSurface.getBoundingClientRect();
    if (
      bounds.width > 0 &&
      bounds.height > 0 &&
      clientX >= bounds.left &&
      clientX <= bounds.right &&
      clientY >= bounds.top &&
      clientY <= bounds.bottom
    ) {
      return group;
    }
  }

  return null;
}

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
  const lifecycle = useSlideLifecycle();
  // The CanvasScene-owned channel keeps its canvas and presentation mounts
  // coherent. The component-local override remains the fallback when this
  // slide is rendered outside CanvasScene.
  const [svgOverride, setSvgOverride] = useState<string | null>(null);
  const { committedSvg, publishCommittedSvg } = useCommittedDiagramSvg(deckId);
  const activeSvg = committedSvg ?? svgOverride ?? svgMarkup;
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
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const drag = useRef<
    { pointerId: number; x: number; y: number; viewX: number; viewY: number; scaleFactor: number } | null
  >(null);
  // Set when a pan gesture moves past the click-noise threshold; consumed by
  // the very next click so its release doesn't drill down or bubble to the
  // canvas's click-to-present.
  const suppressClick = useRef(false);
  const hoveredBoundGroup = useRef<Element | null>(null);

  const setHoveredBoundGroup = (group: Element | null) => {
    if (hoveredBoundGroup.current === group) return;
    hoveredBoundGroup.current?.classList.remove(COORDINATE_HOVER_CLASS);
    hoveredBoundGroup.current = group;
    group?.classList.add(COORDINATE_HOVER_CLASS);
    canvasRef.current?.classList.toggle("has-coordinate-hotspot", group !== null);
  };

  const clearDisposableInteraction = useCallback(() => {
    const canvas = canvasRef.current;
    const pointerId = drag.current?.pointerId;
    if (canvas && pointerId !== undefined && canvas.releasePointerCapture) {
      try {
        if (!canvas.hasPointerCapture || canvas.hasPointerCapture(pointerId)) {
          canvas.releasePointerCapture(pointerId);
        }
      } catch {
        // Pointer capture can already be gone when the scene deactivates.
      }
    }
    drag.current = null;
    suppressClick.current = false;
    canvas?.classList.remove("is-panning", "has-coordinate-hotspot");
    hoveredBoundGroup.current?.classList.remove(COORDINATE_HOVER_CLASS);
    hoveredBoundGroup.current = null;
  }, []);

  useEffect(() => {
    if (!lifecycle.isActive) {
      clearDisposableInteraction();
    }
    return clearDisposableInteraction;
  }, [clearDisposableInteraction, lifecycle.isActive]);

  const clampScale = (scale: number) => clampDiagramView(scale, fit.scale);
  const resetView = () => {
    if (!lifecycle.isActive) return;
    setView({ x: 0, y: 0, scale: 1 });
  };
  const zoomAtCenter = (factor: number) => {
    if (!lifecycle.isActive) return;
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
  };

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

  useEffect(() => {
    if (AuthorSurface === null || !deckId || !lifecycle.isActive) {
      return;
    }

    const onAuthoringShortcut = (event: KeyboardEvent) => {
      const root = rootRef.current;

      if (
        event.defaultPrevented ||
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isTextEntryTarget(event.target) ||
        !root ||
        !ownsAuthoringShortcuts(root, lifecycle.scene)
      ) {
        return;
      }

      const key = event.key.toLowerCase();
      let handled = false;

      if (key === "a" && !authoring) {
        setAuthorAnchor(enterAnchor());
        setAuthoring(true);
        handled = true;
      } else if (key === "b" && authoring && editorControls.current) {
        editorControls.current.toggleBindings();
        handled = true;
      } else if (key === "p" && authoring && editorControls.current) {
        void editorControls.current.done();
        handled = true;
      }

      if (handled) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    window.addEventListener("keydown", onAuthoringShortcut, true);
    return () => window.removeEventListener("keydown", onAuthoringShortcut, true);
  }, [authoring, deckId, fit, lifecycle.isActive, lifecycle.scene, view]);

  const openDrilldown = (group: Element) => {
    if (!lifecycle.isActive) return;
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
    if (!lifecycle.isActive) return;
    if (suppressClick.current) {
      // A pan just ended; its release click must neither drill down nor
      // bubble to the canvas's click-to-present.
      suppressClick.current = false;
      keepLocal(event);
      return;
    }
    const group =
      (event.target as Element).closest("[data-bound-slides]") ??
      boundGroupAtClientPoint(
        event.currentTarget,
        fit,
        view,
        event.clientX,
        event.clientY,
      );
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
    if (!lifecycle.isActive) return;
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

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
    if (!lifecycle.isActive) return;
    const canvas = event.currentTarget;
    const bounds = canvas.getBoundingClientRect();
    // bounds is screen space (affected by any ancestor canvas-zoom CSS
    // transform); fit/view live in layout space (canvas.clientWidth). Divide
    // by the live scale factor to stay in the diagram's own coordinates at
    // any canvas zoom level.
    const scaleFactor = canvas.clientWidth > 0 ? bounds.width / canvas.clientWidth : 1;

    // Same vocabulary as the canvas scene (see canvas/wheelGesture):
    // pinch/modified wheel and desktop mouse-wheel notches zoom; precise
    // trackpad scroll gestures pan. The diagram owns both paths so the
    // host canvas does not also respond.
    if (isCanvasZoomWheel(event)) {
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
    if (!lifecycle.isActive) return;
    // The SVG is pointer-transparent, so every press starts on this canvas.
    // A no-motion release is resolved back to a bound group by coordinates in
    // onCanvasClick; pointer capture therefore no longer costs drilldown.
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
    if (!lifecycle.isActive) return;
    if (!drag.current || drag.current.pointerId !== event.pointerId) {
      setHoveredBoundGroup(
        boundGroupAtClientPoint(
          event.currentTarget,
          fit,
          view,
          event.clientX,
          event.clientY,
        ),
      );
      return;
    }
    setHoveredBoundGroup(null);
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
    if (!lifecycle.isActive) return;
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
    if (!lifecycle.isActive) {
      return;
    }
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
  }, [lifecycle.isActive]);

  useEffect(() => {
    if (!lifecycle.isActive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const updateFit = () => setFit(fitWorld(world, canvas.clientWidth, canvas.clientHeight));
    updateFit();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateFit);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [lifecycle.isActive, world]);

  const keepLocalIfActive = (event: { stopPropagation(): void }) => {
    if (!lifecycle.isActive) return;
    keepLocal(event);
  };

  return (
    <div ref={rootRef} className="diagram-slide" data-diagram-theme={diagramTheme}>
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
        onPointerLeave={() => {
          if (!lifecycle.isActive) return;
          setHoveredBoundGroup(null);
        }}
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
      <div
        className="diagram-slide-islands"
        onPointerDown={keepLocalIfActive}
        onClick={keepLocalIfActive}
      >
        <ViewControlsIsland
          zoomPercent={authoring ? editorZoomPercent : absoluteZoomPercent(fit.scale, view.scale)}
          theme={diagramTheme}
          onZoomOut={() => {
            if (!lifecycle.isActive) return;
            authoring ? editorControls.current?.zoomOut() : zoomAtCenter(0.8);
          }}
          onZoomIn={() => {
            if (!lifecycle.isActive) return;
            authoring ? editorControls.current?.zoomIn() : zoomAtCenter(1.25);
          }}
          onReset={() => {
            if (!lifecycle.isActive) return;
            authoring ? editorControls.current?.reset() : resetView();
          }}
          onToggleTheme={() => {
            if (!lifecycle.isActive) return;
            const next = diagramTheme === "dark" ? "light" : "dark";
            setDiagramTheme(next);
            if (authoring) editorControls.current?.setTheme(next);
          }}
        />
        {AuthorSurface !== null && deckId && (
          <div className="diagram-slide-view-controls diagram-slide-mode-island" data-theme={diagramTheme}>
            <button
              onClick={() => {
                if (!lifecycle.isActive) return;
                if (authoring) {
                  void editorControls.current?.done();
                } else {
                  setAuthorAnchor(enterAnchor());
                  setAuthoring(true);
                }
              }}
              aria-label={authoring ? "Preview this diagram" : "Author this diagram"}
              aria-keyshortcuts={authoring ? "P" : "A"}
            >
              {authoring ? (
                <>
                  <span className="chr-tab-mnemonic">P</span>review
                </>
              ) : (
                <>
                  ✎ <span className="chr-tab-mnemonic">A</span>uthor
                </>
              )}
            </button>
            {authoring && (
              <button
                onClick={() => {
                  if (!lifecycle.isActive) return;
                  editorControls.current?.toggleBindings();
                }}
                aria-label="Slide bindings"
                aria-keyshortcuts="B"
              >
                <span className="chr-tab-mnemonic">B</span>indings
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
            onCommittedSvg={(svg: string) => {
              // Every successful manual commit updates this instance's local
              // fallback and publishes only the SVG to CanvasScene's narrow
              // per-deck session channel.
              setSvgOverride(svg);
              publishCommittedSvg(svg);
            }}
            onExit={(handoff: DrawingHandoff | null) => {
              setAuthoring(false);
              setSaveState("idle");
              if (!handoff) return;
              // Keep the pre-channel local Done handoff for hosts outside
              // CanvasScene. Inside CanvasScene the shared committed SVG has
              // priority and already reached both mounted instances.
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
