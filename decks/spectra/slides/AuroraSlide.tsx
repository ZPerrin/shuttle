import { useCallback, useRef, type PointerEvent } from "react";
import "./spectra.css";

const POINTER_MIN_INTERVAL_MS = 40;

/**
 * SPECTRA 01 — pure CSS. Layered conic/radial gradients, blurred and
 * screen-blended, drift like slow weather over a ridge silhouette. The
 * pointer tilts the whole field and warms its hue via custom properties;
 * updates are rate-limited and the listener never captures, so canvas
 * panning that starts here still works. No canvas anywhere in this slide.
 */
export function AuroraSlide() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const lastMoveRef = useRef(0);

  const applyPointer = useCallback((nx: number, ny: number) => {
    const root = rootRef.current;
    if (!root) {
      return;
    }
    root.style.setProperty("--sp-tilt-x", nx.toFixed(3));
    root.style.setProperty("--sp-tilt-y", ny.toFixed(3));
    root.style.setProperty("--sp-warm", (nx * 18).toFixed(1));
  }, []);

  const handlePointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const now = performance.now();
      if (now - lastMoveRef.current < POINTER_MIN_INTERVAL_MS) {
        return;
      }
      lastMoveRef.current = now;
      const root = rootRef.current;
      if (!root) {
        return;
      }
      const rect = root.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        return;
      }
      applyPointer(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        ((event.clientY - rect.top) / rect.height) * 2 - 1,
      );
    },
    [applyPointer],
  );

  const handlePointerLeave = useCallback(() => applyPointer(0, 0), [applyPointer]);

  return (
    <div
      ref={rootRef}
      className="spectra-slide spectra-aurora"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div className="sp-aurora-field" aria-hidden="true">
        <div className="sp-aurora-layer sp-aurora-veil" />
        <div className="sp-aurora-layer sp-aurora-band" />
        <div className="sp-aurora-layer sp-aurora-curtain" />
        <div className="sp-aurora-layer sp-aurora-horizon" />
      </div>
      <div className="sp-aurora-ridge" aria-hidden="true" />
      <div className="sp-grain" aria-hidden="true" />
      <div className="sp-vignette" aria-hidden="true" />
      <p className="sp-caption">
        <strong>Spectra 01</strong>
        <span>pure css gradients</span>
      </p>
    </div>
  );
}
