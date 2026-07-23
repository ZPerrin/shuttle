import { useEffect, useRef, useState } from "react";
import type { SlideDefinition } from "./types";

type DrilldownModalProps = {
  slides: SlideDefinition[];
  label: string;
  onClose: () => void;
};

/**
 * Full-page (in-slide) carousel over a bound run of real deck slides.
 * In the presentation scene and exported artifacts the slide fills the
 * page, so an absolutely-positioned overlay is the "full page modal".
 */
export function DrilldownModal({ slides, label, onClose }: DrilldownModalProps) {
  const [index, setIndex] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageScale, setStageScale] = useState(1);
  const slide = slides[index];

  const move = (delta: number) =>
    setIndex((current) => (current + delta + slides.length) % slides.length);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" && event.key !== "ArrowRight" && event.key !== "ArrowLeft") {
        return;
      }
      // The modal owns these keys while open: capture-phase + stopPropagation
      // keeps the app keymap (bubble listener on window) from also acting —
      // Escape must close the modal, not exit the presentation scene.
      event.stopPropagation();
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") move(1);
      if (event.key === "ArrowLeft") move(-1);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [slides.length, onClose]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !slide) return;
    const updateScale = () =>
      setStageScale(
        Math.min(stage.clientWidth / slide.width, stage.clientHeight / slide.height),
      );
    updateScale();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateScale);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [slide]);

  if (!slide) return null;

  return (
    <div
      className="drilldown-modal"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      <div className="drilldown-modal-bar">
        <span>{label}</span>
        <span className="drilldown-exit-hint">Esc</span>
        <button className="drilldown-close" onClick={onClose} aria-label="Close drill-down">
          ×
        </button>
      </div>
      <div className="drilldown-stage" ref={stageRef}>
        <div
          className="drilldown-stage-inner"
          style={{
            width: slide.width,
            height: slide.height,
            transform: `scale(${stageScale})`,
          }}
        >
          {slide.content}
        </div>
        {slides.length > 1 && (
          <>
            <button className="drilldown-prev" onClick={() => move(-1)} aria-label="Previous slide">
              ←
            </button>
            <button className="drilldown-next" onClick={() => move(1)} aria-label="Next slide">
              →
            </button>
          </>
        )}
      </div>
      <div className="drilldown-counter">
        {index + 1} / {slides.length}
      </div>
    </div>
  );
}
