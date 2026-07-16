/**
 * Deck controls live on a pannable canvas: every button, slider, and
 * draggable pivot must stop pointer/click propagation so the canvas gesture
 * layer never fights the mechanism.
 */
export const stopClockworkGesture = (event: { stopPropagation: () => void }) =>
  event.stopPropagation();
