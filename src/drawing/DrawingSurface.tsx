// src/drawing/DrawingSurface.tsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentProps } from "react";
import {
  Excalidraw,
  MainMenu,
  Sidebar,
  convertToExcalidrawElements,
  exportToSvg,
  serializeAsJSON,
  getCommonBounds,
} from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import type { NormalizedZoomValue } from "@excalidraw/excalidraw/types";
import { getDeck } from "../decks/registry";
import { DECK_DRAWING_ENDPOINT, parseDeckDrawing, type DrawingBindings } from "./drawingSidecar";
import { stampDrawingSvg } from "./stampDrawingSvg";
import { ViewControlsIsland } from "../slides/ViewControlsIsland";
import { addBinding, moveBinding, removeBinding, toggleBinding } from "./bindingsOps";
import { svgAnchorToScroll, viewportCenterToSvgAnchor } from "./anchorMath";
import { BindingsSidebar } from "./BindingsSidebar";
import "./DrawingSurface.css";

// Version-proof: derive the imperative API type from the component's props.
type ExcalidrawAPI = Parameters<
  NonNullable<ComponentProps<typeof Excalidraw>["excalidrawAPI"]>
>[0];

// Version-proof, same rationale: derive the initial-data shape from the
// component's own props rather than importing Excalidraw's internal type.
type ExcalidrawInitialData = ComponentProps<typeof Excalidraw>["initialData"];

export type SaveState = "idle" | "saving" | "saved" | "error";

// exportToSvg's own default (constants.ts DEFAULT_EXPORT_PADDING) — not
// re-exported from the package root, so pinned here and passed explicitly
// to exportToSvg so the anchor math below can rely on it never drifting.
const EXPORT_PADDING = 10;

/**
 * The svg + camera state handed back to the caller when authoring exits, so
 * the preview can resume exactly where the author left off instead of
 * reloading and re-fitting from scratch.
 */
export type DrawingHandoff = {
  svg: string;
  /** Viewport anchor in SVG coordinates (svg px == scene px, shifted by export padding). */
  anchor: { x: number; y: number; zoom: number };
  theme: "light" | "dark";
};

/**
 * Imperative surface handed up to an embedding host (DiagramSlide's mode
 * island) so it can drive zoom/theme/bindings/exit without this component
 * needing to render its own top-right chip cluster or bottom-left island —
 * the host owns that chrome instead, persistently, across the Author/
 * Preview flip.
 */
export type EditorControls = {
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
  toggleBindings: () => void;
  setTheme: (theme: "light" | "dark") => void;
  done: () => Promise<void>;
};

/** Dev-only Excalidraw authoring surface for one deck's drawing sidecars. */
export function DrawingSurface({
  deckId,
  onExit,
  initialTheme = "dark",
  initialAnchor,
  onControls,
  onZoomPercent,
  onSaveState,
}: {
  deckId: string;
  onExit?: (handoff: DrawingHandoff | null) => void;
  initialTheme?: "light" | "dark";
  /** Viewport anchor to open on, in svg coordinates — the entry-side mirror
   * of DrawingHandoff's exit anchor, applied once the scene is ready. */
  initialAnchor?: { x: number; y: number; zoom: number };
  /**
   * Presence of `onControls` switches this component to embedded mode: the
   * host (DiagramSlide) owns all chrome — no internal zoom/theme island, no
   * top-right Preview chip or save-state text, no Bindings trigger in
   * renderTopRightUI (the Sidebar itself still mounts; it's opened via
   * `controls.toggleBindings`). Registered on mount, nulled on unmount.
   */
  onControls?: (controls: EditorControls | null) => void;
  /** Fed from onChange, embedded mode only; bails out on an unchanged value. */
  onZoomPercent?: (pct: number) => void;
  /** Mirrors internal saveState, embedded mode only. */
  onSaveState?: (state: SaveState) => void;
}) {
  const embedded = onControls !== undefined;
  const deck = getDeck(deckId);
  const apiRef = useRef<ExcalidrawAPI | null>(null);
  const [initialData, setInitialData] = useState<
    { elements: unknown[] } | null | "loading" | "load-error"
  >("loading");
  const [bindings, setBindings] = useState<DrawingBindings>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [sidebarDocked, setSidebarDocked] = useState(true);
  const [editorTheme, setEditorTheme] = useState<"light" | "dark">(initialTheme);
  const [zoomPercent, setZoomPercent] = useState(100);
  const appliedAnchorRef = useRef(false);

  // Embedded mode only: mirror saveState up to the host (its mode island
  // shows the save-state text now, not renderTopRightUI).
  useEffect(() => {
    onSaveState?.(saveState);
  }, [saveState, onSaveState]);

  // Always edit the committed file, never a stale in-memory copy.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(`${DECK_DRAWING_ENDPOINT}?deck=${deckId}`);
        if (!response.ok) {
          // A corrupt committed sidecar (500 from the plugin) must not be
          // treated as "no drawing" — that would let the next Save overwrite
          // the recoverable file with an empty scene.
          if (!cancelled) setInitialData("load-error");
          return;
        }
        const payload = (await response.json()) as { drawing: unknown | null };
        if (cancelled) return;
        if (payload.drawing) {
          const drawing = parseDeckDrawing(payload.drawing);
          setBindings(drawing.bindings);
          setInitialData({ elements: drawing.scene.elements });
        } else {
          setInitialData(null);
        }
      } catch {
        if (!cancelled) setInitialData("load-error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [deckId]);

  // Entry continuity: apply the incoming viewport anchor exactly once, as
  // soon as the scene actually has elements in it. initialData resolving
  // and excalidrawAPI firing both precede this — but neither guarantees
  // Excalidraw has yet applied `initialData` to its own scene (empirically,
  // getSceneElements() can still read 0 right after excalidrawAPI's own
  // callback fires), so this is invoked from onChange below, which fires
  // reliably once the seeded scene actually lands.
  // Returns whether it just applied the anchor, so callers (onChange below)
  // know their OWN appState snapshot is now stale for zoomPercent purposes —
  // updateScene's own follow-up onChange call carries the fresh value.
  const applyInitialAnchor = useCallback(
    (elements: readonly { id: string }[]): boolean => {
      if (appliedAnchorRef.current) return false;
      if (!initialAnchor) return false;
      const api = apiRef.current;
      if (!api || elements.length === 0) return false;
      appliedAnchorRef.current = true;

      // Inverse of the exit mapping in save() below — see anchorMath.ts.
      const [minX, minY] = getCommonBounds(api.getSceneElements());
      const appState = api.getAppState();
      const zoom = initialAnchor.zoom;
      const { scrollX, scrollY } = svgAnchorToScroll(
        initialAnchor,
        { width: appState.width, height: appState.height },
        { minX, minY },
        EXPORT_PADDING,
      );
      api.updateScene({
        appState: {
          zoom: { value: zoom as NormalizedZoomValue },
          scrollX,
          scrollY,
        },
      });
      // Set directly (not left to the next onChange): this call's own
      // internal-state update would otherwise make the follow-up onChange's
      // nextZoomPercent === zoomPercent comparison find no diff, silently
      // swallowing the notification embedded mode depends on.
      const pct = Math.round(zoom * 100);
      setZoomPercent(pct);
      onZoomPercent?.(pct);
      return true;
    },
    [initialAnchor, onZoomPercent],
  );

  const save = useCallback(async (): Promise<DrawingHandoff | null> => {
    const api = apiRef.current;
    if (!api) return null;
    setSaveState("saving");
    try {
      const elements = api.getSceneElements(); // non-deleted, scene order
      const appState = api.getAppState();
      const files = api.getFiles();

      // Prune bindings for elements that no longer exist.
      const liveIds = new Set(elements.map((element) => element.id));
      const liveBindings = Object.fromEntries(
        Object.entries(bindings).filter(([elementId]) => liveIds.has(elementId)),
      );

      const svgNode = await exportToSvg({
        elements,
        appState: { ...appState, exportBackground: false },
        files,
        exportPadding: EXPORT_PADDING,
      });
      const svg = stampDrawingSvg(
        svgNode.outerHTML,
        // containerId only exists on text elements; other element types in
        // the union don't have the property at all.
        elements.map(({ id, width, height, boundElements, ...rest }) => ({
          id,
          width,
          height,
          containerId: "containerId" in rest ? rest.containerId : null,
          boundElements,
        })),
        liveBindings,
      );
      const scene = JSON.parse(serializeAsJSON(elements, appState, files, "local"));

      const response = await fetch(DECK_DRAWING_ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          deckId,
          drawing: { version: 1, scene, bindings: liveBindings },
          svg,
        }),
      });
      // Prune the CURRENT state (not the entry-time snapshot) so a binding
      // toggle made while this POST was in flight survives the save.
      setBindings((current) =>
        Object.fromEntries(
          Object.entries(current).filter(([elementId]) => liveIds.has(elementId)),
        ),
      );
      if (!response.ok) {
        setSaveState("error");
        return null;
      }
      setSaveState("saved");

      // Anchor: the current viewport's center, mapped into the exported
      // svg's coordinate space — inverse of applyInitialAnchor above; see
      // anchorMath.ts.
      const [minX, minY] =
        elements.length > 0 ? getCommonBounds(elements) : [0, 0, 0, 0];
      const anchor = viewportCenterToSvgAnchor(
        {
          width: appState.width,
          height: appState.height,
          zoom: appState.zoom.value,
          scrollX: appState.scrollX,
          scrollY: appState.scrollY,
        },
        { minX, minY },
        EXPORT_PADDING,
      );
      return {
        svg,
        anchor,
        theme: editorTheme,
      };
    } catch {
      setSaveState("error");
      return null;
    }
  }, [bindings, deckId, editorTheme]);

  const done = useCallback(async () => {
    const handoff = await save();
    // save() already flips saveState to "error" on failure — Done simply
    // doesn't exit in that case, leaving the failure visible.
    if (handoff) onExit?.(handoff);
  }, [save, onExit]);

  // Kept current every render but read through a ref so handleApi's own
  // identity below stays permanently stable (see its comment).
  const applyInitialAnchorRef = useRef(applyInitialAnchor);
  applyInitialAnchorRef.current = applyInitialAnchor;

  // Stabilize the excalidrawAPI ref-setter so it isn't a fresh function per
  // render — Excalidraw calls this prop like a mount ref, so a changing
  // identity across renders would re-invoke it (null, then the api) on
  // every render instead of once at mount.
  const handleApi = useCallback((api: ExcalidrawAPI) => {
    apiRef.current = api;
    // Defensive: if the scene somehow already has elements by the time the
    // api arrives, don't wait for the next onChange to place the anchor.
    applyInitialAnchorRef.current(api.getSceneElements());
  }, []);

  // Wired to the shared ViewControlsIsland — standalone mode renders it
  // directly below; embedded mode exposes these same actions via
  // `controls` instead, for the host's persistent island to call. Stable
  // identity (empty deps): each only ever reads apiRef.current fresh at
  // call time, so there's no state to close over.
  // zoomPercent itself updates via the onChange handler below, which fires
  // for programmatic updateScene calls the same as for user interaction.
  const zoomAtCenterEditor = useCallback((factor: number) => {
    const api = apiRef.current;
    if (!api) return;
    const s = api.getAppState();
    const next = Math.min(30, Math.max(0.1, s.zoom.value * factor));
    const cx = s.width / 2;
    const cy = s.height / 2;
    api.updateScene({
      appState: {
        zoom: { value: next as NormalizedZoomValue },
        scrollX: cx / next - (cx / s.zoom.value - s.scrollX),
        scrollY: cy / next - (cy / s.zoom.value - s.scrollY),
      },
    });
  }, []);

  const resetEditorView = useCallback(() => {
    const api = apiRef.current;
    if (!api) return;
    api.scrollToContent(api.getSceneElements(), { fitToViewport: true });
  }, []);

  const toggleBindingsSidebar = useCallback(() => {
    apiRef.current?.toggleSidebar({ name: "bindings" });
  }, []);

  // Embedded mode: hand this up so the host's persistent mode island can
  // drive zoom/theme/bindings/exit without this component rendering any of
  // its own top-right or bottom-left chrome. Identity changes whenever
  // `done` does (i.e. whenever save's own deps change) — harmless, just a
  // re-registration; the host only ever stores the latest one in a ref.
  const controls = useMemo<EditorControls>(
    () => ({
      zoomIn: () => zoomAtCenterEditor(1.25),
      zoomOut: () => zoomAtCenterEditor(0.8),
      reset: resetEditorView,
      toggleBindings: toggleBindingsSidebar,
      setTheme: setEditorTheme,
      done,
    }),
    [zoomAtCenterEditor, resetEditorView, toggleBindingsSidebar, done],
  );

  useEffect(() => {
    if (!onControls) return;
    onControls(controls);
    return () => onControls(null);
  }, [controls, onControls]);

  // Ordering semantics (append-at-end on add, adjacent-swap on reorder,
  // prune-to-empty on remove) live in bindingsOps.ts, pinned by direct unit
  // tests. Single-selection editing (order-aware) goes through
  // moveBinding/removeBinding/addBinding; multi-selection is quick-toggle
  // only via toggleBinding.
  const handleToggleBinding = (slideId: string) => {
    setSaveState("idle");
    setBindings((current) => toggleBinding(current, selectedIds, slideId));
  };

  const handleMoveBinding = (elementId: string, slideId: string, delta: number) => {
    setSaveState("idle");
    setBindings((current) => moveBinding(current, elementId, slideId, delta));
  };

  const handleRemoveBinding = (elementId: string, slideId: string) => {
    setSaveState("idle");
    setBindings((current) => removeBinding(current, elementId, slideId));
  };

  const handleAddBinding = (elementId: string, slideId: string) => {
    setSaveState("idle");
    setBindings((current) => addBinding(current, elementId, slideId));
  };

  // Kept current every render but read through a ref so the probe below
  // registers once and never closes over a stale `save` (same pattern as
  // applyInitialAnchorRef above).
  const saveRef = useRef(save);
  saveRef.current = save;

  // Standing verification probe, __shuttle style: seed scenes and save
  // programmatically so agents can author deterministically.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as Record<string, unknown>).__shuttleDrawing = {
      getApi: () => apiRef.current,
      seed: (skeleton: Parameters<typeof convertToExcalidrawElements>[0]) => {
        apiRef.current?.updateScene({ elements: convertToExcalidrawElements(skeleton) });
      },
      setBindings,
      save: () => saveRef.current(),
    };
    return () => {
      delete (window as unknown as Record<string, unknown>).__shuttleDrawing;
    };
  }, []);

  const renderTopRightUI = useCallback(() => {
    // Embedded: the host's persistent mode island owns Bindings/Preview/
    // save-state entirely now — nothing to render up here.
    if (embedded) return null;
    return (
      <div className="drawing-surface-toprightui">
        <Sidebar.Trigger
          name="bindings"
          title="Slide bindings"
          className="drawing-surface-bindings-trigger"
        >
          ⇢ Bindings
        </Sidebar.Trigger>
        {saveState === "saving" && (
          <span className="drawing-surface-savestate">Saving…</span>
        )}
        {saveState === "saved" && (
          <span className="drawing-surface-savestate drawing-surface-ok">Committed ✓</span>
        )}
        {saveState === "error" && (
          <span className="drawing-surface-savestate drawing-surface-err">Save failed</span>
        )}
        <button
          className="drawing-surface-chip drawing-surface-chip-primary"
          onClick={() => void done()}
        >
          Preview
        </button>
      </div>
    );
  }, [embedded, saveState, done]);

  if (!deck) {
    return <div className="drawing-surface-missing">Unknown deck “{deckId}”.</div>;
  }
  if (initialData === "loading") {
    return null;
  }
  if (initialData === "load-error") {
    return (
      <div className="drawing-surface-missing">
        Drawing sidecar unreadable — fix or delete decks/{deckId}/deck.drawing.json.
      </div>
    );
  }

  return (
    <div className={embedded ? "drawing-surface drawing-surface--embedded" : "drawing-surface"}>
      <div className="drawing-surface-editor">
        <Excalidraw
          excalidrawAPI={handleApi}
          initialData={(initialData ?? undefined) as ExcalidrawInitialData}
          theme={editorTheme}
          onChange={(elements, appState) => {
            const justApplied = applyInitialAnchor(elements);
            const next = Object.keys(appState.selectedElementIds ?? {});
            setSelectedIds((current) =>
              next.length === current.length && next.every((id, index) => id === current[index])
                ? current
                : next,
            );
            // If the anchor was just applied, this appState snapshot
            // predates that updateScene call — its own follow-up onChange
            // (already scheduled) carries the post-anchor zoom instead.
            if (!justApplied) {
              const nextZoomPercent = Math.round(appState.zoom.value * 100);
              if (nextZoomPercent !== zoomPercent) {
                setZoomPercent(nextZoomPercent);
                onZoomPercent?.(nextZoomPercent);
              }
            }
          }}
          renderTopRightUI={renderTopRightUI}
        >
          <MainMenu>
            <MainMenu.DefaultItems.LoadScene />
            <MainMenu.DefaultItems.Export />
            <MainMenu.DefaultItems.SaveAsImage />
            <MainMenu.DefaultItems.ClearCanvas />
            <MainMenu.Item onSelect={() => void save()}>Save to deck</MainMenu.Item>
          </MainMenu>
          <BindingsSidebar
            deck={deck}
            deckId={deckId}
            bindings={bindings}
            selectedIds={selectedIds}
            docked={sidebarDocked}
            onDockChange={setSidebarDocked}
            onMoveBinding={handleMoveBinding}
            onRemoveBinding={handleRemoveBinding}
            onAddBinding={handleAddBinding}
            onToggleBinding={handleToggleBinding}
          />
        </Excalidraw>
      </div>
      {/* Embedded: the host renders its own persistent island wired to
          `controls` instead — rendering this one too would double the
          zoom/theme chrome. */}
      {!embedded && (
        <div className="drawing-surface-island">
          <ViewControlsIsland
            zoomPercent={zoomPercent}
            theme={editorTheme}
            onZoomOut={() => zoomAtCenterEditor(0.8)}
            onZoomIn={() => zoomAtCenterEditor(1.25)}
            onReset={resetEditorView}
            onToggleTheme={() => setEditorTheme((current) => (current === "dark" ? "light" : "dark"))}
          />
        </div>
      )}
    </div>
  );
}
