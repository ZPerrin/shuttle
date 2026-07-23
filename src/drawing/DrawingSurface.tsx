// src/drawing/DrawingSurface.tsx
import { useCallback, useEffect, useRef, useState } from "react";
import type { ComponentProps } from "react";
import {
  Excalidraw,
  convertToExcalidrawElements,
  exportToSvg,
  serializeAsJSON,
} from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import { getDeck } from "../decks/registry";
import { loadTheme } from "../app/theme";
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

/** Dev-only Excalidraw authoring surface for one deck's drawing sidecars. */
export function DrawingSurface({ deckId, onExit }: { deckId: string; onExit?: () => void }) {
  const deck = getDeck(deckId);
  const apiRef = useRef<ExcalidrawAPI | null>(null);
  // Read once at mount: the surface remounts per visit, so a live theme
  // subscription isn't needed to stay in sync with the app.
  const themeRef = useRef(loadTheme());
  const [initialData, setInitialData] = useState<
    { elements: unknown[] } | null | "loading" | "load-error"
  >("loading");
  const [bindings, setBindings] = useState<DrawingBindings>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saveState, setSaveState] = useState<SaveState>("idle");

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

  const save = useCallback(async () => {
    const api = apiRef.current;
    if (!api) return;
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
      setSaveState(response.ok ? "saved" : "error");
    } catch {
      setSaveState("error");
    }
  }, [bindings, deckId]);

  // Stabilize the excalidrawAPI ref-setter so it isn't a fresh function per render.
  const handleApi = useCallback((api: ExcalidrawAPI) => {
    apiRef.current = api;
  }, []);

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

  const selectionBindings =
    selectedIds.length === 1 ? (bindings[selectedIds[0]]?.slideIds ?? []) : [];

  return (
    <div className="drawing-surface">
      <div className="drawing-surface-editor">
        <Excalidraw
          excalidrawAPI={handleApi}
          theme={themeRef.current}
          initialData={(initialData ?? undefined) as ExcalidrawInitialData}
          onChange={(_elements, appState) => {
            const next = Object.keys(appState.selectedElementIds ?? {});
            setSelectedIds((current) =>
              next.length === current.length && next.every((id, index) => id === current[index])
                ? current
                : next,
            );
          }}
        />
      </div>
      <aside className="drawing-surface-panel">
        <header>
          <strong>{deck.title}</strong>
          <span className="drawing-surface-deck-id">?draw={deckId}</span>
        </header>
        {selectedIds.length === 0 ? (
          <p className="drawing-surface-hint">Select a drawn element to bind it to slides.</p>
        ) : (
          <>
            <p className="drawing-surface-hint">
              Binding {selectedIds.length === 1 ? "1 element" : `${selectedIds.length} elements`}
            </p>
            <ul className="drawing-surface-slides">
              {deck.slideRoute.map((slideId) => (
                <li key={slideId}>
                  <label>
                    <input
                      type="checkbox"
                      checked={selectionBindings.includes(slideId)}
                      onChange={() => toggleBinding(slideId)}
                    />
                    {slideId}
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
        <footer>
          <button className="drawing-surface-save" onClick={() => void save()}>
            {saveState === "saving" ? "Saving…" : "Save drawing"}
          </button>
          {saveState === "saved" && <span className="drawing-surface-ok">Committed ✓</span>}
          {saveState === "error" && <span className="drawing-surface-err">Save failed</span>}
          {onExit && (
            <button className="drawing-surface-done" onClick={onExit}>
              Done
            </button>
          )}
        </footer>
      </aside>
    </div>
  );
}
