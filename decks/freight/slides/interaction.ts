/**
 * Freight controls must not fight the canvas gestures: every control stops
 * propagation on pointerdown (so a press never starts a canvas pan) and on
 * click (so activation never reaches slide-level handlers).
 */
export const stopFreightGesture = (event: { stopPropagation: () => void }) =>
  event.stopPropagation();
