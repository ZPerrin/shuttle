// src/drawing/BindingsSidebar.tsx
//
// Presentational slide-bindings editor, extracted from DrawingSurface. Reads
// selection + bindings, renders the docked Excalidraw Sidebar, and calls back
// up through the bindingsOps-shaped handlers — it holds no bindings-relevant
// state of its own (sidebarDocked stays lifted, since Excalidraw's Sidebar
// needs it as a controlled prop from the host). The one exception is the
// slide-picker filter text below: pure display state, irrelevant to the
// bindings model, so it stays local rather than threading through the host.
import { useMemo, useState } from "react";
import { Sidebar } from "@excalidraw/excalidraw";
import type { Deck } from "../decks/types";
import type { DrawingBindings } from "./drawingSidecar";

/** One pickable slide, flattened out of a deck's full slide set. Built from
 * `deck.slides`, never `slideRoute` — a route omits off-route slides, and
 * cross-deck drill-down targets are off-route by design (decks/README.md). */
type SlideOption = {
  id: string;
  hint: string | null;
};

type SlideGroup = {
  deck: Deck;
  options: SlideOption[];
};

function deckSlideOptions(deck: Deck): SlideOption[] {
  return deck.slides.map((slide) => ({
    id: slide.id,
    hint: slide.label ?? slide.searchText ?? null,
  }));
}

/** Every slide on the canvas, grouped by deck, with the drawing's own deck
 * first — that's the common case and it should stay one click — followed by
 * the rest in registry (canvas stack) order. */
function buildSlideGroups(ownDeck: Deck, allDecks: readonly Deck[]): SlideGroup[] {
  const others = allDecks.filter((deck) => deck.id !== ownDeck.id);
  return [ownDeck, ...others].map((deck) => ({ deck, options: deckSlideOptions(deck) }));
}

function matchesFilter(option: SlideOption, query: string): boolean {
  if (query.length === 0) return true;
  const needle = query.toLowerCase();
  return (
    option.id.toLowerCase().includes(needle) ||
    (option.hint?.toLowerCase().includes(needle) ?? false)
  );
}

/** Narrows every group to options that pass the filter and aren't in
 * `exclude`, then drops groups left with nothing to show. */
function filterGroups(
  groups: readonly SlideGroup[],
  filter: string,
  exclude: ReadonlySet<string>,
): SlideGroup[] {
  return groups
    .map(({ deck, options }) => ({
      deck,
      options: options.filter((option) => !exclude.has(option.id) && matchesFilter(option, filter)),
    }))
    .filter(({ options }) => options.length > 0);
}

const NO_EXCLUSIONS: ReadonlySet<string> = new Set();

function SlidePickerGroups({
  groups,
  renderOption,
}: {
  groups: readonly SlideGroup[];
  renderOption: (option: SlideOption) => React.ReactNode;
}) {
  if (groups.length === 0) {
    return <p className="drawing-surface-run-empty">No matching slides.</p>;
  }
  return (
    <>
      {groups.map(({ deck, options }) => (
        <div key={deck.id} className="drawing-surface-add-group">
          <p className="drawing-surface-add-group-title">{deck.title}</p>
          <ul className="drawing-surface-add-list">{options.map(renderOption)}</ul>
        </div>
      ))}
    </>
  );
}

export function BindingsSidebar({
  deck,
  deckId,
  allDecks,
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
  /** Every registered deck (this drawing's own deck included), for the
   * cross-deck slide census — see buildSlideGroups. */
  allDecks: readonly Deck[];
  bindings: DrawingBindings;
  selectedIds: readonly string[];
  docked: boolean;
  onDockChange: (docked: boolean) => void;
  onMoveBinding: (elementId: string, slideId: string, delta: number) => void;
  onRemoveBinding: (elementId: string, slideId: string) => void;
  onAddBinding: (elementId: string, slideId: string) => void;
  onToggleBinding: (slideId: string) => void;
}) {
  const [filter, setFilter] = useState("");
  const singleElementId = selectedIds.length === 1 ? selectedIds[0] : null;
  const singleRun = singleElementId ? bindings[singleElementId]?.slideIds ?? [] : [];
  const boundSet = useMemo(() => new Set(singleRun), [singleRun]);

  const groups = useMemo(() => buildSlideGroups(deck, allDecks), [deck, allDecks]);
  const addableGroups = useMemo(
    () => filterGroups(groups, filter, boundSet),
    [groups, filter, boundSet],
  );
  const toggleableGroups = useMemo(
    () => filterGroups(groups, filter, NO_EXCLUSIONS),
    [groups, filter],
  );

  return (
    <Sidebar name="bindings" docked={docked} onDock={onDockChange}>
      <Sidebar.Header>Slide bindings</Sidebar.Header>
      <div className="drawing-surface-sidebar-body">
        <p className="drawing-surface-deck-hint">
          <strong>{deck.title}</strong>
          <span className="drawing-surface-deck-id">{deckId}</span>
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
            <div className="drawing-surface-add-slide">
              <p className="drawing-surface-hint">Add slide</p>
              <input
                type="text"
                className="drawing-surface-filter"
                placeholder="Filter by id or title…"
                aria-label="Filter slides"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              />
              <SlidePickerGroups
                groups={addableGroups}
                renderOption={(option) => (
                  <li key={option.id}>
                    <span className="drawing-surface-add-slide-id">{option.id}</span>
                    {option.hint && (
                      <span className="drawing-surface-add-slide-hint">{option.hint}</span>
                    )}
                    <button
                      onClick={() => onAddBinding(singleElementId, option.id)}
                      aria-label={`Add ${option.id}`}
                    >
                      +
                    </button>
                  </li>
                )}
              />
            </div>
          </>
        )}
        {selectedIds.length > 1 && (
          <>
            <p className="drawing-surface-hint">
              Editing {selectedIds.length} elements — select one to reorder
            </p>
            <input
              type="text"
              className="drawing-surface-filter"
              placeholder="Filter by id or title…"
              aria-label="Filter slides"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
            <SlidePickerGroups
              groups={toggleableGroups}
              renderOption={(option) => (
                <li key={option.id}>
                  <label>
                    <input
                      type="checkbox"
                      // Multi-selection is quick-toggle only — the run order
                      // it produces isn't surfaced per element here, so
                      // checkboxes never render pre-checked.
                      checked={false}
                      onChange={() => onToggleBinding(option.id)}
                    />
                    <span className="drawing-surface-add-slide-id">{option.id}</span>
                    {option.hint && (
                      <span className="drawing-surface-add-slide-hint">{option.hint}</span>
                    )}
                  </label>
                </li>
              )}
            />
          </>
        )}
      </div>
    </Sidebar>
  );
}
