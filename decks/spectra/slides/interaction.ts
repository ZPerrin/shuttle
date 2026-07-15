/**
 * Spectra controls sit on a pannable canvas: every button and slider stops
 * pointerdown and click so the workbench never mistakes a control press for
 * a canvas drag. Pointer-tracking surfaces (aurora, type) deliberately do
 * NOT use this — they listen to pointermove without capturing anything.
 */
export const stopSpectraGesture = (event: { stopPropagation: () => void }) =>
  event.stopPropagation();
