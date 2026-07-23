import {
  isValidElement,
  useEffect,
  useMemo,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { clearSearchHighlights } from "./searchHighlights";

export type SearchItem = {
  slideId: string;
  title: string;
  deckId: string;
  deckTitle: string;
  slideIndex: number;
  slideTotal: number;
  searchableText?: string;
};

type SearchPaletteProps = {
  isOpen: boolean;
  slides: SearchItem[];
  activeSlideId?: string;
  onPreview: (slideId: string) => void;
  onAccept: (slideId: string) => void;
  onQueryChange?: (query: string) => void;
};

/** Flatten a slide's rendered content into the plain text search indexes over. */
export function extractSearchableText(value: ReactNode): string {
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  if (Array.isArray(value)) {
    return value.map(extractSearchableText).join(" ");
  }

  if (isValidElement<{ children?: ReactNode }>(value)) {
    return extractSearchableText(value.props.children);
  }

  return "";
}

export function filterGlobalSlides(
  slides: SearchItem[],
  query: string,
): SearchItem[] {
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

export function SearchPalette({
  isOpen,
  slides,
  activeSlideId,
  onPreview,
  onAccept,
  onQueryChange,
}: SearchPaletteProps) {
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

    const currentIndex = slides.findIndex((slide) => slide.slideId === activeSlideId);

    setQuery("");
    setHighlightIndex(currentIndex >= 0 ? currentIndex : 0);
    onQueryChange?.("");
    // Opening is the reset boundary; previewing a result changes activeSlideId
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
    onPreview(candidates[normalizedIndex].slideId);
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
    <div className="search-palette">
      <header className="search-palette-heading">
        <div>
          <span>Canvas scene</span>
          <strong>Search slides</strong>
        </div>
        <span className="search-palette-count">{matches.length} results</span>
      </header>
      <input
        className="search-palette-filter"
        aria-label="Search global slides"
        aria-controls="search-palette-results"
        aria-activedescendant={matches[activeIndex] ? `global-slide-${matches[activeIndex].slideId}` : undefined}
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
      <p className="search-palette-hint">
        <kbd>↑</kbd><kbd>↓</kbd> preview · <kbd>Enter</kbd> next result · <kbd>Esc</kbd> close
      </p>
      <div
        id="search-palette-results"
        className="search-palette-results"
        role="listbox"
        aria-label="Matching slides"
      >
        {matches.map((slide, index) => (
          <button
            key={slide.slideId}
            id={`global-slide-${slide.slideId}`}
            type="button"
            role="option"
            aria-selected={index === activeIndex}
            className={`search-palette-item${
              index === activeIndex ? " search-palette-item-active" : ""
            }`}
            // No hover preview: hovering a result must not move the camera, so
            // the list can be scrolled without the canvas flying around.
            // Selection is by click (below) or the ↑/↓ hotkeys.
            onClick={() => {
              onPreview(slide.slideId);
              onAccept(slide.slideId);
            }}
          >
            <span className="search-palette-title">{slide.title}</span>
            <span className="search-palette-meta">
              {slide.deckTitle} · {slide.slideIndex + 1}/{slide.slideTotal}
            </span>
          </button>
        ))}
        {matches.length === 0 ? (
          <p className="search-palette-empty">No matching slides</p>
        ) : null}
      </div>
    </div>
  );
}
