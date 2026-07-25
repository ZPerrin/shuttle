import { useCallback, useState } from "react";

// "create" is the one surface with no chrome-rail tab: it is summoned by N
// (and only when the scaffold endpoint answers), acted on, and gone — so it
// renders as its own centered overlay rather than as a rail panel.
export type SurfaceId = "command" | "map" | "search" | "export" | "settings" | "create";

/** One chrome surface open at a time; a surface's own summon toggles it away. */
export function useSurfaces() {
  const [active, setActive] = useState<SurfaceId | null>(null);
  const toggle = useCallback(
    (id: SurfaceId) => setActive((current) => (current === id ? null : id)),
    [],
  );
  /** Close only if this surface is the open one (no-op otherwise). */
  const close = useCallback(
    (id: SurfaceId) => setActive((current) => (current === id ? null : current)),
    [],
  );
  const dismiss = useCallback(() => setActive(null), []);
  return { active, toggle, close, dismiss };
}
