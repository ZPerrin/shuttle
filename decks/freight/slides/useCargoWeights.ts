import { useEffect, useState } from "react";

/**
 * Weigh a bundled asset at runtime. fetch() accepts both forms the import can
 * take — an http: URL in dev, a data: URI in the exported artifact — so this
 * is the only sanctioned scale; the URL itself is never parsed.
 */
export function measureAssetBytes(url: string): Promise<number> {
  return fetch(url)
    .then((response) => response.blob())
    .then((blob) => blob.size);
}

/**
 * Resolve true byte weights for a stable list of cargo items. Entries appear
 * in the returned record as each measurement lands; callers render a
 * "measuring…" state for ids still missing. In environments without fetch
 * (jsdom) the record simply stays empty.
 */
export function useCargoWeights(
  items: ReadonlyArray<{ id: string; url: string }>,
): Record<string, number> {
  const [weights, setWeights] = useState<Record<string, number>>({});

  useEffect(() => {
    if (typeof fetch !== "function") {
      return;
    }
    let cancelled = false;
    for (const item of items) {
      void measureAssetBytes(item.url)
        .then((bytes) => {
          if (!cancelled) {
            setWeights((current) => ({ ...current, [item.id]: bytes }));
          }
        })
        .catch(() => {
          // A failed weigh-in just leaves the scale reading "measuring…".
        });
    }
    return () => {
      cancelled = true;
    };
  }, [items]);

  return weights;
}
