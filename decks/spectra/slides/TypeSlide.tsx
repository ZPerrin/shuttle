import { useCallback, useRef, type PointerEvent } from "react";
import "./spectra.css";

const POINTER_MIN_INTERVAL_MS = 40;

/**
 * SPECTRA 05 — the CSS-only 3D finale. Glass panes float in a real
 * perspective space (preserve-3d + backdrop-filter refraction) around one
 * line of giant type. The pointer steers the whole space; idle float is
 * gated behind prefers-reduced-motion so the still frame stands on its own.
 * No images, no fonts, no canvas.
 */
export function TypeSlide() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const lastMoveRef = useRef(0);

  const applyPointer = useCallback((nx: number, ny: number) => {
    const root = rootRef.current;
    if (!root) {
      return;
    }
    root.style.setProperty("--sp-px", nx.toFixed(3));
    root.style.setProperty("--sp-py", ny.toFixed(3));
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
      className="spectra-slide spectra-type"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div className="sp-type-backdrop" aria-hidden="true" />
      <div className="sp-type-space">
        <div className="sp-type-pane sp-type-pane-a" aria-hidden="true" />
        <div className="sp-type-pane sp-type-pane-b" aria-hidden="true" />
        <div className="sp-type-pane sp-type-pane-c" aria-hidden="true" />
        <h2 className="sp-type-headline">
          The browser painted
          <br />
          all of this.
        </h2>
        <div className="sp-type-pane sp-type-pane-d" aria-hidden="true" />
        <div className="sp-type-pane sp-type-pane-e" aria-hidden="true" />
      </div>
      <div className="sp-grain" aria-hidden="true" />
      <div className="sp-vignette" aria-hidden="true" />
      <p className="sp-caption sp-caption-light">
        <strong>Spectra 05</strong>
        <span>css transforms only</span>
      </p>
    </div>
  );
}
