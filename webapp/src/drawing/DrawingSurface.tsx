// src/drawing/DrawingSurface.tsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentProps } from "react";
import {
  Excalidraw,
  MainMenu,
  convertToExcalidrawElements,
  exportToSvg,
  serializeAsJSON,
  getCommonBounds,
} from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import type { NormalizedZoomValue } from "@excalidraw/excalidraw/types";
import { getDeck, getRegisteredDecks } from "../decks/registry";
import { DECK_DRAWING_ENDPOINT, parseDeckDrawing, type DrawingBindings } from "./drawingSidecar";
import { stampDrawingSvg } from "./stampDrawingSvg";
import { clampEditorZoom } from "../slides/fitWorld";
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

/**
 * Dev-only Excalidraw authoring surface for one deck's drawing sidecars.
 * Always embedded: the host (DiagramSlide) owns all chrome (zoom/theme
 * island, Bindings/Preview toggle, save-state text) via `controls` — this
 * component renders no top-right or bottom-left chrome of its own.
 */
export function DrawingSurface({
  deckId,
  onExit,
  onCommittedSvg,
  initialTheme = "dark",
  initialAnchor,
  onControls,
  onZoomPercent,
  onSaveState,
}: {
  deckId: string;
  onExit?: (handoff: DrawingHandoff | null) => void;
  /** Called only after a nonempty drawing has been committed successfully. */
  onCommittedSvg?: (svg: string) => void;
  initialTheme?: "light" | "dark";
  /** Viewport anchor to open on, in svg coordinates — the entry-side mirror
   * of DrawingHandoff's exit anchor, applied once the scene is ready. */
  initialAnchor?: { x: number; y: number; zoom: number };
  /** Imperative zoom/theme/bindings/exit actions for the host's persistent
   * mode island to call. Registered on mount, nulled on unmount. */
  onControls: (controls: EditorControls | null) => void;
  /** Fed from onChange; bails out on an unchanged value. */
  onZoomPercent?: (pct: number) => void;
  /** Mirrors internal saveState. */
  onSaveState?: (state: SaveState) => void;
}) {
  const deck = getDeck(deckId);
  // Static for the lifetime of the app (built at module load), so a plain
  // memo with no deps is enough — the sidebar's cross-deck slide picker
  // needs the full registry, not just this drawing's own deck.
  const allDecks = useMemo(() => getRegisteredDecks(), []);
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

  // Mirror saveState up to the host — its mode island shows the save-state
  // text; this component renders none of its own.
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

  // Entry continuity: apply the incoming viewport anchor exactly once.
  //
  // A seeded deck (initialData has elements) needs to wait: initialData
  // resolving and excalidrawAPI firing both precede the scene actually
  // landing (empirically, getSceneElements() can still read 0 right after
  // excalidrawAPI's own callback fires), so for that case this is invoked
  // from onChange below, which fires reliably once the seeded scene lands —
  // gated on elements.length > 0 as the readiness signal.
  //
  // A genuinely empty deck (initialData === null, nothing drawn yet ever)
  // would never clear that gate — elements.length stays 0 until the
  // operator's first gesture, so the anchor used to land for the first time
  // mid-gesture on the first drawn element (the "appears top-left, then
  // jumps to center" bug). There's no seeded content to wait for in this
  // case (getCommonBounds of an empty scene is trivially (0,0) regardless of
  // timing), so it applies immediately at mount instead, from handleApi's
  // defensive call below.
  //
  // Returns whether it just applied the anchor, so callers (onChange below)
  // know their OWN appState snapshot is now stale for zoomPercent purposes —
  // updateScene's own follow-up onChange call carries the fresh value.
  const applyInitialAnchor = useCallback(
    (elements: readonly { id: string }[]): boolean => {
      if (appliedAnchorRef.current) return false;
      if (!initialAnchor) return false;
      const api = apiRef.current;
      if (!api) return false;
      if (initialData !== null && elements.length === 0) return false;
      appliedAnchorRef.current = true;

      // Inverse of the exit mapping in save() below — see anchorMath.ts.
      const [minX, minY] = getCommonBounds(api.getSceneElements());
      const appState = api.getAppState();
      const zoom = clampEditorZoom(initialAnchor.zoom);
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
    [initialAnchor, initialData, onZoomPercent],
  );

  const save = useCallback(async (): Promise<DrawingHandoff | null | "empty"> => {
    const api = apiRef.current;
    if (!api) return null;
    const elements = api.getSceneElements(); // non-deleted, scene order
    if (elements.length === 0) {
      // exportToSvg on an empty scene has no content to bound and produces
      // a degenerate ~20×20 viewBox — writing that would clobber a real
      // committed drawing on disk with a near-invisible one. But an empty
      // scene isn't a FAILURE — there's simply nothing to write. Skip the
      // export/POST entirely and say so via the ordinary idle state, leaving
      // the committed drawing on disk untouched; the caller (done()) reads
      // this sentinel to still exit instead of getting the operator stuck
      // behind an "error" state with no way out.
      setSaveState("idle");
      return "empty";
    }
    setSaveState("saving");
    try {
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
      const handoff = {
        svg,
        anchor,
        theme: editorTheme,
      };
      setSaveState("saved");
      onCommittedSvg?.(handoff.svg);
      return handoff;
    } catch {
      setSaveState("error");
      return null;
    }
  }, [bindings, deckId, editorTheme, onCommittedSvg]);

  const done = useCallback(async () => {
    const result = await save();
    if (result === null) return;
    // An empty scene (the "empty" sentinel) is not a failure: exit cleanly
    // with no handoff so the preview keeps showing the untouched committed
    // svg. A genuine failure returns null above and Done simply doesn't
    // exit — the work is unsaved and still live in the scene, so leaving
    // would lose it.
    onExit?.(result === "empty" ? null : result);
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
    // This is where a genuinely empty deck's anchor actually gets applied
    // (see applyInitialAnchor's comment) — it also covers the defensive
    // case where a seeded scene's elements somehow already landed by the
    // time the api arrives, so there's no need to wait for onChange either.
    applyInitialAnchorRef.current(api.getSceneElements());
  }, []);

  // Exposed to the host via `controls` for its persistent mode island to
  // call. Stable identity (empty deps): each only ever reads apiRef.current
  // fresh at call time, so there's no state to close over.
  // zoomPercent itself updates via the onChange handler below, which fires
  // for programmatic updateScene calls the same as for user interaction.
  const zoomAtCenterEditor = useCallback((factor: number) => {
    const api = apiRef.current;
    if (!api) return;
    const s = api.getAppState();
    const next = clampEditorZoom(s.zoom.value * factor);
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

  // Hand this up so the host's persistent mode island can drive
  // zoom/theme/bindings/exit without this component rendering any chrome of
  // its own. Identity changes whenever `done` does (i.e. whenever save's own
  // deps change) — harmless, just a re-registration; the host only ever
  // stores the latest one in a ref.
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
    <div className="drawing-surface">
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
            allDecks={allDecks}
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
    </div>
  );
}
