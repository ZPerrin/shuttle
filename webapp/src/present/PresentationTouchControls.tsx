import { useRef, type PointerEvent as ReactPointerEvent } from "react";

const SWIPE_CLAIM_PX = 14;
const SWIPE_NAV_PX = 56;
const SWIPE_AXIS_RATIO = 1.35;

type PresentationSwipeOptions = {
  canGoPrevious: boolean;
  canGoNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
};

type SwipeState = {
  pointerId: number;
  startX: number;
  startY: number;
  claimed: boolean;
};

function canStartPresentationSwipe(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return true;
  }

  return (
    target.closest(
      [
        "button",
        "input",
        "textarea",
        "select",
        "a[href]",
        "[contenteditable='true']",
        "[role='button']",
        ".diagram-slide",
        ".presentation-controls",
      ].join(","),
    ) === null
  );
}

function isHorizontalSwipe(dx: number, dy: number, threshold: number): boolean {
  return Math.abs(dx) >= threshold && Math.abs(dx) >= Math.abs(dy) * SWIPE_AXIS_RATIO;
}

export function usePresentationSwipe({
  canGoPrevious,
  canGoNext,
  onPrevious,
  onNext,
}: PresentationSwipeOptions) {
  const swipeRef = useRef<SwipeState | null>(null);

  return {
    onPointerDown(event: ReactPointerEvent<HTMLElement>) {
      if (event.pointerType !== "touch" || !canStartPresentationSwipe(event.target)) {
        return;
      }

      swipeRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        claimed: false,
      };
    },

    onPointerMove(event: ReactPointerEvent<HTMLElement>) {
      const swipe = swipeRef.current;

      if (!swipe || swipe.pointerId !== event.pointerId) {
        return;
      }

      const dx = event.clientX - swipe.startX;
      const dy = event.clientY - swipe.startY;

      if (!swipe.claimed && isHorizontalSwipe(dx, dy, SWIPE_CLAIM_PX)) {
        swipe.claimed = true;
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }

      if (swipe.claimed) {
        event.preventDefault();
        event.stopPropagation();
      }
    },

    onPointerUp(event: ReactPointerEvent<HTMLElement>) {
      const swipe = swipeRef.current;

      if (!swipe || swipe.pointerId !== event.pointerId) {
        return;
      }

      swipeRef.current = null;
      const dx = event.clientX - swipe.startX;
      const dy = event.clientY - swipe.startY;

      if (!isHorizontalSwipe(dx, dy, SWIPE_NAV_PX)) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      if (dx < 0 && canGoNext) {
        onNext();
      } else if (dx > 0 && canGoPrevious) {
        onPrevious();
      }
    },

    onPointerCancel(event: ReactPointerEvent<HTMLElement>) {
      if (swipeRef.current?.pointerId === event.pointerId) {
        swipeRef.current = null;
      }
    },
  };
}

type PresentationTouchControlsProps = {
  progressLabel: string;
  previousLabel: string;
  nextLabel: string;
  canGoPrevious: boolean;
  canGoNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onExit: () => void;
};

export function PresentationTouchControls({
  progressLabel,
  previousLabel,
  nextLabel,
  canGoPrevious,
  canGoNext,
  onPrevious,
  onNext,
  onExit,
}: PresentationTouchControlsProps) {
  return (
    <nav
      className="presentation-controls presentation-touch-controls"
      aria-label="Mobile presentation controls"
    >
      <button
        type="button"
        aria-label={`Touch ${previousLabel.toLowerCase()}`}
        disabled={!canGoPrevious}
        onClick={onPrevious}
      >
        Prev
      </button>
      <p className="presentation-progress">{progressLabel}</p>
      <button
        type="button"
        aria-label={`Touch ${nextLabel.toLowerCase()}`}
        disabled={!canGoNext}
        onClick={onNext}
      >
        Next
      </button>
      <button type="button" aria-label="Exit deck" onClick={onExit}>
        Exit
      </button>
    </nav>
  );
}
