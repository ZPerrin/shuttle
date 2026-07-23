// src/drawing/DrawingSurface.tsx
import { useCallback, useEffect, useRef, useState } from "react";
import type { ComponentProps } from "react";
import {
  Excalidraw,
  Footer,
  MainMenu,
  Sidebar,
  convertToExcalidrawElements,
  exportToSvg,
  serializeAsJSON,
  getCommonBounds,
} from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import { getDeck } from "../decks/registry";
import { DECK_DRAWING_ENDPOINT, parseDeckDrawing, type DrawingBindings } from "./drawingSidecar";
import { stampDrawingSvg } from "./stampDrawingSvg";
import "./DrawingSurface.css";

// Version-proof: derive the imperative API type from the component's props.
type ExcalidrawAPI = Parameters<
  NonNullable<ComponentProps<typeof Excalidraw>["excalidrawAPI"]>
>[0];

// Version-proof, same rationale: derive the initial-data shape from the
// component's own props rather than importing Excalidraw's internal type.
type ExcalidrawInitialData = ComponentProps<typeof Excalidraw>["initialData"];

type SaveState = "idle" | "saving" | "saved" | "error";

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

/** Dev-only Excalidraw authoring surface for one deck's drawing sidecars. */
export function DrawingSurface({
  deckId,
  onExit,
  initialTheme = "dark",
}: {
  deckId: string;
  onExit?: (handoff: DrawingHandoff | null) => void;
  initialTheme?: "light" | "dark";
}) {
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

      // Anchor: the current viewport's center, in scene coordinates, then
      // shifted into the exported svg's coordinate space. Excalidraw's
      // screen->scene mapping is scene = screen / zoom - scroll; exportToSvg
      // lays its viewBox out at (minX - padding, minY - padding), so a scene
      // point maps to svg coords via (scene - min + padding).
      const [minX, minY] =
        elements.length > 0 ? getCommonBounds(elements) : [0, 0, 0, 0];
      const sceneX = appState.width / 2 / appState.zoom.value - appState.scrollX;
      const sceneY = appState.height / 2 / appState.zoom.value - appState.scrollY;
      return {
        svg,
        anchor: {
          x: sceneX - minX + EXPORT_PADDING,
          y: sceneY - minY + EXPORT_PADDING,
          zoom: appState.zoom.value,
        },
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

  // Stabilize the excalidrawAPI ref-setter so it isn't a fresh function per render.
  const handleApi = useCallback((api: ExcalidrawAPI) => {
    apiRef.current = api;
  }, []);

  // Multi-selection quick-toggle: in/out of ALL selected elements' runs,
  // appending at the end on add. Single-selection editing (order-aware)
  // goes through moveBinding/removeBinding/addBinding below instead.
  const toggleBinding = (slideId: string) => {
    setSaveState("idle");
    setBindings((current) => {
      const next = { ...current };
      for (const elementId of selectedIds) {
        const slideIds = next[elementId]?.slideIds ?? [];
        const updated = slideIds.includes(slideId)
          ? slideIds.filter((id) => id !== slideId)
          : [...slideIds, slideId];
        if (updated.length === 0) {
          delete next[elementId];
        } else {
          next[elementId] = { slideIds: updated };
        }
      }
      return next;
    });
  };

  const moveBinding = (elementId: string, slideId: string, delta: number) => {
    setSaveState("idle");
    setBindings((current) => {
      const run = current[elementId]?.slideIds;
      if (!run) return current;
      const index = run.indexOf(slideId);
      const swapWith = index + delta;
      if (index === -1 || swapWith < 0 || swapWith >= run.length) return current;
      const next = [...run];
      [next[index], next[swapWith]] = [next[swapWith], next[index]];
      return { ...current, [elementId]: { slideIds: next } };
    });
  };

  const removeBinding = (elementId: string, slideId: string) => {
    setSaveState("idle");
    setBindings((current) => {
      const run = current[elementId]?.slideIds;
      if (!run) return current;
      const updated = run.filter((id) => id !== slideId);
      const next = { ...current };
      if (updated.length === 0) {
        delete next[elementId];
      } else {
        next[elementId] = { slideIds: updated };
      }
      return next;
    });
  };

  const addBinding = (elementId: string, slideId: string) => {
    setSaveState("idle");
    setBindings((current) => {
      const run = current[elementId]?.slideIds ?? [];
      if (run.includes(slideId)) return current;
      return { ...current, [elementId]: { slideIds: [...run, slideId] } };
    });
  };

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
      save,
    };
    return () => {
      delete (window as unknown as Record<string, unknown>).__shuttleDrawing;
    };
  }, [save]);

  const renderTopRightUI = useCallback(() => {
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
  }, [saveState, done]);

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

  const singleElementId = selectedIds.length === 1 ? selectedIds[0] : null;
  const singleRun = singleElementId ? bindings[singleElementId]?.slideIds ?? [] : [];
  const remainingSlides = singleElementId
    ? deck.slideRoute.filter((slideId) => !singleRun.includes(slideId))
    : [];

  return (
    <div className="drawing-surface">
      <div className="drawing-surface-editor">
        <Excalidraw
          excalidrawAPI={handleApi}
          initialData={(initialData ?? undefined) as ExcalidrawInitialData}
          theme={editorTheme}
          onChange={(_elements, appState) => {
            const next = Object.keys(appState.selectedElementIds ?? {});
            setSelectedIds((current) =>
              next.length === current.length && next.every((id, index) => id === current[index])
                ? current
                : next,
            );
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
          <Footer>
            <button
              className="drawing-surface-theme-button"
              onClick={() => setEditorTheme((current) => (current === "dark" ? "light" : "dark"))}
              aria-label={`Switch editor to ${editorTheme === "dark" ? "light" : "dark"} theme`}
              aria-pressed={editorTheme === "light"}
            >
              {editorTheme === "dark" ? "☼" : "◐"}
            </button>
          </Footer>
          <Sidebar name="bindings" docked={sidebarDocked} onDock={setSidebarDocked}>
            <Sidebar.Header>Slide bindings</Sidebar.Header>
            <div className="drawing-surface-sidebar-body">
              <p className="drawing-surface-deck-hint">
                <strong>{deck.title}</strong>
                <span className="drawing-surface-deck-id">?draw={deckId}</span>
              </p>
              {selectedIds.length === 0 && (
                <p className="drawing-surface-hint">
                  Select a drawn element to bind it to slides.
                </p>
              )}
              {singleElementId && (
                <>
                  <ol className="drawing-surface-run">
                    {singleRun.length === 0 && (
                      <li className="drawing-surface-run-empty">No slides bound yet.</li>
                    )}
                    {singleRun.map((slideId, index) => (
                      <li key={slideId} className="drawing-surface-run-row">
                        <span className="drawing-surface-run-index">{index + 1}</span>
                        <span className="drawing-surface-run-slide">{slideId}</span>
                        <button
                          disabled={index === 0}
                          onClick={() => moveBinding(singleElementId, slideId, -1)}
                          aria-label={`Move ${slideId} earlier`}
                        >
                          ↑
                        </button>
                        <button
                          disabled={index === singleRun.length - 1}
                          onClick={() => moveBinding(singleElementId, slideId, 1)}
                          aria-label={`Move ${slideId} later`}
                        >
                          ↓
                        </button>
                        <button
                          onClick={() => removeBinding(singleElementId, slideId)}
                          aria-label={`Remove ${slideId}`}
                        >
                          ✕
                        </button>
                      </li>
                    ))}
                  </ol>
                  {remainingSlides.length > 0 && (
                    <div className="drawing-surface-add-slide">
                      <p className="drawing-surface-hint">Add slide</p>
                      <ul className="drawing-surface-add-list">
                        {remainingSlides.map((slideId) => (
                          <li key={slideId}>
                            <span>{slideId}</span>
                            <button
                              onClick={() => addBinding(singleElementId, slideId)}
                              aria-label={`Add ${slideId}`}
                            >
                              +
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
              {selectedIds.length > 1 && (
                <>
                  <p className="drawing-surface-hint">
                    Editing {selectedIds.length} elements — select one to reorder
                  </p>
                  <ul className="drawing-surface-slides">
                    {deck.slideRoute.map((slideId) => (
                      <li key={slideId}>
                        <label>
                          <input
                            type="checkbox"
                            // Multi-selection is quick-toggle only — the run
                            // order it produces isn't surfaced per element
                            // here, so checkboxes never render pre-checked.
                            checked={false}
                            onChange={() => toggleBinding(slideId)}
                          />
                          {slideId}
                        </label>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </Sidebar>
        </Excalidraw>
      </div>
    </div>
  );
}
