import { useCallback, useState } from "react";

export type SurfaceId = "command" | "readout" | "search" | "export" | "settings";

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
