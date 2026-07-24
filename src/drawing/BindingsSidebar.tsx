// src/drawing/BindingsSidebar.tsx
//
// Presentational slide-bindings editor, extracted from DrawingSurface. Reads
// selection + bindings, renders the docked Excalidraw Sidebar, and calls back
// up through the bindingsOps-shaped handlers — it holds no state of its own
// (sidebarDocked stays lifted, since Excalidraw's Sidebar needs it as a
// controlled prop from the host).
import { Sidebar } from "@excalidraw/excalidraw";
import type { Deck } from "../decks/types";
import type { DrawingBindings } from "./drawingSidecar";

export function BindingsSidebar({
  deck,
  deckId,
  bindings,
  selectedIds,
  docked,
  onDockChange,
  onMoveBinding,
  onRemoveBinding,
  onAddBinding,
  onToggleBinding,
}: {
  deck: Deck;
  deckId: string;
  bindings: DrawingBindings;
  selectedIds: readonly string[];
  docked: boolean;
  onDockChange: (docked: boolean) => void;
  onMoveBinding: (elementId: string, slideId: string, delta: number) => void;
  onRemoveBinding: (elementId: string, slideId: string) => void;
  onAddBinding: (elementId: string, slideId: string) => void;
  onToggleBinding: (slideId: string) => void;
}) {
  const singleElementId = selectedIds.length === 1 ? selectedIds[0] : null;
  const singleRun = singleElementId ? bindings[singleElementId]?.slideIds ?? [] : [];
  const remainingSlides = singleElementId
    ? deck.slideRoute.filter((slideId) => !singleRun.includes(slideId))
    : [];

  return (
    <Sidebar name="bindings" docked={docked} onDock={onDockChange}>
      <Sidebar.Header>Slide bindings</Sidebar.Header>
      <div className="drawing-surface-sidebar-body">
        <p className="drawing-surface-deck-hint">
          <strong>{deck.title}</strong>
          <span className="drawing-surface-deck-id">?draw={deckId}</span>
        </p>
        {selectedIds.length === 0 && (
          <p className="drawing-surface-hint">Select a drawn element to bind it to slides.</p>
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
                    onClick={() => onMoveBinding(singleElementId, slideId, -1)}
                    aria-label={`Move ${slideId} earlier`}
                  >
                    ↑
                  </button>
                  <button
                    disabled={index === singleRun.length - 1}
                    onClick={() => onMoveBinding(singleElementId, slideId, 1)}
                    aria-label={`Move ${slideId} later`}
                  >
                    ↓
                  </button>
                  <button
                    onClick={() => onRemoveBinding(singleElementId, slideId)}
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
                        onClick={() => onAddBinding(singleElementId, slideId)}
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
                      // Multi-selection is quick-toggle only — the run order
                      // it produces isn't surfaced per element here, so
                      // checkboxes never render pre-checked.
                      checked={false}
                      onChange={() => onToggleBinding(slideId)}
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
  );
}
