export type Direction = "left" | "right" | "up" | "down";

type Centroid = { x: number; y: number };

/** Centroid of each deck's slides, keyed by deckId. Slides without a deckId are ignored. */
export function deckCentroids(
  slides: ReadonlyArray<{ deckId?: string; x: number; y: number }>,
): Map<string, Centroid> {
  const sums = new Map<string, { x: number; y: number; count: number }>();

  for (const slide of slides) {
    if (!slide.deckId) {
      continue;
    }

    const running = sums.get(slide.deckId) ?? { x: 0, y: 0, count: 0 };

    running.x += slide.x;
    running.y += slide.y;
    running.count += 1;
    sums.set(slide.deckId, running);
  }

  const centroids = new Map<string, Centroid>();

  for (const [deckId, { x, y, count }] of sums) {
    centroids.set(deckId, { x: x / count, y: y / count });
  }

  return centroids;
}

/**
 * Nearest deck in the direction's half-plane: candidates must lie strictly
 * beyond the origin deck's centroid on the primary axis (left = smaller x,
 * right = larger x, up = smaller y, down = larger y).
 * Score = |primary-axis delta| + 2 * |off-axis delta|; lowest wins.
 * Returns null when fromDeckId is unknown or no candidate exists.
 */
export function neighborDeck(
  centroids: Map<string, Centroid>,
  fromDeckId: string,
  direction: Direction,
): string | null {
  const origin = centroids.get(fromDeckId);

  if (!origin) {
    return null;
  }

  const isHorizontal = direction === "left" || direction === "right";

  let best: string | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const [deckId, centroid] of centroids) {
    if (deckId === fromDeckId) {
      continue;
    }

    const dx = centroid.x - origin.x;
    const dy = centroid.y - origin.y;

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
    const offAxisDelta = isHorizontal ? dy : dx;
    const score = Math.abs(primaryDelta) + 2 * Math.abs(offAxisDelta);

    if (score < bestScore) {
      bestScore = score;
      best = deckId;
    }
  }

  return best;
}
