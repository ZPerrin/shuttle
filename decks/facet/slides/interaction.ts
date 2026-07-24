/** Keep deck controls from becoming canvas pan/slide activation gestures. */
export const stopFacetGesture = (event: { stopPropagation: () => void }) =>
  event.stopPropagation();
