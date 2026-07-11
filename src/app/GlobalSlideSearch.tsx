import { useEffect, useMemo, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { clearSearchHighlights } from "./searchHighlights";

export type GlobalSlideSearchItem = {
  sceneId: string;
  title: string;
  deckId: string;
  deckTitle: string;
  slideIndex: number;
  slideTotal: number;
  searchableText?: string;
};

type GlobalSlideSearchProps = {
  isOpen: boolean;
  slides: GlobalSlideSearchItem[];
  activeSceneId?: string;
  onPreview: (sceneId: string) => void;
  onAccept: (sceneId: string) => void;
  onQueryChange?: (query: string) => void;
};

export function filterGlobalSlides(
  slides: GlobalSlideSearchItem[],
  query: string,
): GlobalSlideSearchItem[] {
  const needles = query.trim().toLowerCase().split(/\s+/).filter(Boolean);

  if (needles.length === 0) {
    return slides;
  }

  return slides.filter((slide) => {
    const haystack = [
      slide.title,
      slide.searchableText,
    ].join(" ").toLowerCase();

    return needles.every((needle) => haystack.includes(needle));
  });
}

export function GlobalSlideSearch({
  isOpen,
  slides,
  activeSceneId,
  onPreview,
  onAccept,
  onQueryChange,
}: GlobalSlideSearchProps) {
  const [query, setQuery] = useState("");
  const [highlightIndex, setHighlightIndex] = useState(0);
  const matches = useMemo(() => filterGlobalSlides(slides, query), [query, slides]);
  const activeIndex = Math.min(highlightIndex, Math.max(0, matches.length - 1));

  useEffect(() => {
    if (!isOpen) {
      setQuery("");
      setHighlightIndex(0);
      onQueryChange?.("");
      return;
    }

    const currentIndex = slides.findIndex((slide) => slide.sceneId === activeSceneId);

    setQuery("");
    setHighlightIndex(currentIndex >= 0 ? currentIndex : 0);
    onQueryChange?.("");
    // Opening is the reset boundary; previewing a result changes activeSceneId
    // and must not clear the live query or its highlights.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

  function previewIndex(nextIndex: number, candidates = matches) {
    if (candidates.length === 0) {
      setHighlightIndex(0);
      return;
    }

    const normalizedIndex = ((nextIndex % candidates.length) + candidates.length) % candidates.length;

    setHighlightIndex(normalizedIndex);
    onPreview(candidates[normalizedIndex].sceneId);
  }

  function handleFilterKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      previewIndex(activeIndex + 1);
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      previewIndex(activeIndex - 1);
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();

      if (matches.length === 0) {
        clearSearchHighlights();
        return;
      }

      previewIndex(activeIndex + 1);
    }
  }

  return (
    <div
      id="global-slide-search"
      className="global-slide-search"
      role="dialog"
      aria-label="Global slide search"
      aria-modal="false"
    >
      <header className="global-slide-search-heading">
        <div>
          <span>Global stage</span>
          <strong>Search slides</strong>
        </div>
        <span className="global-slide-search-count">{matches.length} results</span>
      </header>
      <input
        className="global-slide-search-filter"
        aria-label="Search global slides"
        aria-controls="global-slide-search-results"
        aria-activedescendant={matches[activeIndex] ? `global-slide-${matches[activeIndex].sceneId}` : undefined}
        placeholder="Search slide content, title, or deck…"
        autoFocus
        value={query}
        onChange={(event) => {
          const nextQuery = event.currentTarget.value;
          const nextMatches = filterGlobalSlides(slides, nextQuery);

          clearSearchHighlights();
          setQuery(nextQuery);
          onQueryChange?.(nextQuery);
          previewIndex(0, nextMatches);
        }}
        onKeyDown={handleFilterKeyDown}
      />
      <p className="global-slide-search-hint">
        <kbd>↑</kbd><kbd>↓</kbd> preview · <kbd>Enter</kbd> next result · <kbd>Esc</kbd> close
      </p>
      <div
        id="global-slide-search-results"
        className="global-slide-search-results"
        role="listbox"
        aria-label="Matching slides"
      >
        {matches.map((slide, index) => (
          <button
            key={slide.sceneId}
            id={`global-slide-${slide.sceneId}`}
            type="button"
            role="option"
            aria-selected={index === activeIndex}
            className={`global-slide-search-item${
              index === activeIndex ? " global-slide-search-item-active" : ""
            }`}
            onPointerEnter={() => previewIndex(index)}
            onClick={() => {
              onPreview(slide.sceneId);
              onAccept(slide.sceneId);
            }}
          >
            <span className="global-slide-search-title">{slide.title}</span>
            <span className="global-slide-search-meta">
              {slide.deckTitle} · {slide.slideIndex + 1}/{slide.slideTotal}
            </span>
          </button>
        ))}
        {matches.length === 0 ? (
          <p className="global-slide-search-empty">No matching slides</p>
        ) : null}
      </div>
    </div>
  );
}
