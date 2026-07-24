import { useEffect, useRef, useState } from "react";
import type { SlideDefinition } from "./types";

type DrilldownModalProps = {
  slides: SlideDefinition[];
  label: string;
  onClose: () => void;
};

// Local mirror of src/app/keymap.ts's isTextEntryTarget: src/slides has no
// existing import from src/app, so a small local predicate avoids being the
// first to introduce that cross-layer dependency for one helper.
const isTextEntryTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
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
    setIndex((current) => {
      const next = current + delta;
      if (next >= slides.length || next < 0) {
        // Past either end of the run: pop back out to the diagram, like Escape.
        onClose();
        return current;
      }
      return next;
    });

  useEffect(() => {
    const capturedKeys = new Set([
      "Escape",
      "ArrowRight",
      "ArrowLeft",
      " ",
      "PageDown",
      "PageUp",
      "Home",
      "End",
    ]);

    const onKeyDown = (event: KeyboardEvent) => {
      if (!capturedKeys.has(event.key)) {
        return;
      }
      // Let text entry (an input/textarea/contenteditable inside the bound
      // slide's content) keep its own arrow/Escape handling — the modal
      // must not hijack navigation or dismissal out from under it.
      if (isTextEntryTarget(event.target)) {
        return;
      }
      // The modal owns these keys while open: capture-phase + stopPropagation
      // keeps the presentation keymap (bubble listener on window in
      // PresentationApp) from also acting on them — e.g. Escape must close
      // the modal, not exit the presentation scene, and Space/PageDown must
      // not also advance the presentation stop underneath the modal.
      event.stopPropagation();
      // preventDefault too: stopPropagation alone leaves the key's default
      // action live — Space would still activate a focused control inside
      // the bound slide's content while also paging the modal.
      event.preventDefault();
      switch (event.key) {
        case "Escape":
          onClose();
          break;
        case "ArrowRight":
        case "PageDown":
          move(1);
          break;
        case " ":
          move(event.shiftKey ? -1 : 1);
          break;
        case "ArrowLeft":
        case "PageUp":
          move(-1);
          break;
        case "Home":
        case "End":
          // Swallowed: the modal has no "jump to first/last bound slide"
          // affordance, so these are just kept from leaking to the
          // presentation keymap underneath.
          break;
      }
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
      </div>
    </div>
  );
}
