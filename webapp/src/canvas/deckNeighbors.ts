export type Direction = "left" | "right" | "up" | "down";

export type DeckAnchor = {
  x: number;
  y: number;
};

type DeckSpan = {
  cx: number;
  cy: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

/**
 * One stable global position per deck: the top-left anchor of its card group.
 * Stack depth and an expanded row may add positive offsets to other slides,
 * but neither changes where the deck itself lives on the canvas.
 */
export function deckAnchors(
  slides: ReadonlyArray<{ deckId?: string; x: number; y: number }>,
): Map<string, DeckAnchor> {
  const anchors = new Map<string, DeckAnchor>();

  for (const slide of slides) {
    if (!slide.deckId) continue;
    const current = anchors.get(slide.deckId);

    anchors.set(slide.deckId, {
      x: Math.min(current?.x ?? Number.POSITIVE_INFINITY, slide.x),
      y: Math.min(current?.y ?? Number.POSITIVE_INFINITY, slide.y),
    });
  }

  return anchors;
}

/**
 * Directional neighbor among stable deck anchors. A candidate must be
 * strictly beyond the origin on the requested axis; primary-axis distance
 * wins, with off-axis distance penalized so aligned grid/row/column cells
 * beat diagonals.
 */
export function neighborDeckByAnchor(
  anchors: Map<string, DeckAnchor>,
  fromDeckId: string,
  direction: Direction,
): string | null {
  const origin = anchors.get(fromDeckId);

  if (!origin) return null;

  const isHorizontal = direction === "left" || direction === "right";
  let best: string | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const [deckId, anchor] of anchors) {
    if (deckId === fromDeckId) continue;

    const dx = anchor.x - origin.x;
    const dy = anchor.y - origin.y;
    const beyond =
      direction === "left"
        ? dx < 0
        : direction === "right"
          ? dx > 0
          : direction === "up"
            ? dy < 0
            : dy > 0;

    if (!beyond) continue;

    const primaryDelta = Math.abs(isHorizontal ? dx : dy);
    const offAxisDelta = Math.abs(isHorizontal ? dy : dx);
    const score = primaryDelta + 2 * offAxisDelta;

    if (score < bestScore) {
      bestScore = score;
      best = deckId;
    }
  }

  return best;
}

/**
 * Per-deck centroid (of slide origins) plus bounding extent (of slide
 * rects, origin..origin+size), keyed by deckId. Slides without a deckId
 * are ignored. Width/height default to 0 when absent.
 */
export function deckSpans(
  slides: ReadonlyArray<{ deckId?: string; x: number; y: number; width?: number; height?: number }>,
): Map<string, DeckSpan> {
  const sums = new Map<string, { x: number; y: number; count: number }>();
  const spans = new Map<string, DeckSpan>();

  for (const slide of slides) {
    if (!slide.deckId) {
      continue;
    }

    const running = sums.get(slide.deckId) ?? { x: 0, y: 0, count: 0 };

    running.x += slide.x;
    running.y += slide.y;
    running.count += 1;
    sums.set(slide.deckId, running);

    const width = slide.width ?? 0;
    const height = slide.height ?? 0;
    const minX = slide.x;
    const maxX = slide.x + width;
    const minY = slide.y;
    const maxY = slide.y + height;

    const existing = spans.get(slide.deckId);

    if (!existing) {
      spans.set(slide.deckId, { cx: 0, cy: 0, minX, maxX, minY, maxY });
    } else {
      existing.minX = Math.min(existing.minX, minX);
      existing.maxX = Math.max(existing.maxX, maxX);
      existing.minY = Math.min(existing.minY, minY);
      existing.maxY = Math.max(existing.maxY, maxY);
    }
  }

  for (const [deckId, { x, y, count }] of sums) {
    const span = spans.get(deckId);

    if (span) {
      span.cx = x / count;
      span.cy = y / count;
    }
  }

  return spans;
}

/**
 * Nearest deck in the direction's half-plane: candidates must lie strictly
 * beyond the origin deck's centroid on the primary axis (left = smaller x,
 * right = larger x, up = smaller y, down = larger y).
 * Score = |primary-axis centroid delta| + 2 * off-axis extent gap; lowest
 * wins. The off-axis gap is the distance between the two decks' extents on
 * the off axis, 0 when those extents overlap (the common case for decks
 * stacked in one global column/row) — this keeps a wide multi-slide deck's
 * off-axis reach from being penalized the way its stretched centroid would be.
 * Returns null when fromDeckId is unknown or no candidate exists.
 */
export function neighborDeck(
  spans: Map<string, DeckSpan>,
  fromDeckId: string,
  direction: Direction,
): string | null {
  const origin = spans.get(fromDeckId);

  if (!origin) {
    return null;
  }

  const isHorizontal = direction === "left" || direction === "right";

  let best: string | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const [deckId, span] of spans) {
    if (deckId === fromDeckId) {
      continue;
    }

    const dx = span.cx - origin.cx;
    const dy = span.cy - origin.cy;

    const beyond =
      direction === "left"
        ? dx < 0
        : direction === "right"
          ? dx > 0
          : direction === "up"
            ? dy < 0
            : dy > 0;

    if (!beyond) {
      continue;
    }

    const primaryDelta = isHorizontal ? dx : dy;
    const offAxisGap = isHorizontal
      ? Math.max(0, origin.minY - span.maxY, span.minY - origin.maxY)
      : Math.max(0, origin.minX - span.maxX, span.minX - origin.maxX);
    const score = Math.abs(primaryDelta) + 2 * offAxisGap;

    if (score < bestScore) {
      bestScore = score;
      best = deckId;
    }
  }

  return best;
}
