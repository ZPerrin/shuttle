import type { CanvasAddress } from "./canvasAddress";
import type { DeckLayoutMode } from "../canvas/deckLayout";

export type AddressIntentContext = {
  slides: ReadonlyArray<{ id: string; deckId?: string }>;
  framesById: ReadonlyMap<string, { id: string; slideId: string }>;
  routeFrameIds: readonly string[];
  /** Fallback for `view=presentation` with no resolvable slide. */
  activeSlideId: string;
};

export type AddressViewportAction =
  | { kind: "coordinates"; x?: number; y?: number; scale?: number }
  | { kind: "frame"; frameId: string; scale?: number }
  | { kind: "slide"; slideId: string; scale?: number }
  | { kind: "none" };

export type AddressIntent = {
  subjectPatch: {
    slideId?: string;
    sourceDeckId?: string;
    frameId?: string;
    routeIndex?: number;
  };
  presentedSlideId?: string;
  deckLayoutMode?: DeckLayoutMode;
  viewportAction: AddressViewportAction;
};

/**
 * Boot-address resolution. Semantic targets (frame, then slide) win over raw
 * coordinates; unknown ids fall through so a stale link degrades to the
 * default boot view instead of crashing or half-applying.
 */
export function resolveAddressIntent(
  address: CanvasAddress,
  context: AddressIntentContext,
): AddressIntent {
  const addressedFrame = address.frameId
    ? context.framesById.get(address.frameId)
    : undefined;
  const addressedSlide = address.slideId
    ? context.slides.find((slide) => slide.id === address.slideId)
    : undefined;
  const resolvedSlideId = addressedFrame?.slideId ?? addressedSlide?.id;
  const sourceDeckId = resolvedSlideId
    ? context.slides.find((slide) => slide.id === resolvedSlideId)?.deckId
    : undefined;
  const routeIndex = addressedFrame
    ? context.routeFrameIds.indexOf(addressedFrame.id)
    : -1;

  const viewportAction: AddressViewportAction = addressedFrame
    ? { kind: "frame", frameId: addressedFrame.id, scale: address.scale }
    : resolvedSlideId
      ? { kind: "slide", slideId: resolvedSlideId, scale: address.scale }
      : address.x !== undefined || address.y !== undefined
        ? { kind: "coordinates", x: address.x, y: address.y, scale: address.scale }
        : { kind: "none" };

  return {
    subjectPatch: {
      ...(resolvedSlideId ? { slideId: resolvedSlideId } : {}),
      ...(sourceDeckId ? { sourceDeckId } : {}),
      // A slide addressed without a frame must clear the boot-default frame:
      // the URL writer would otherwise pair the slide with a foreign frame=
      // that hijacks the next reload (frame beats slide).
      ...(resolvedSlideId ? { frameId: addressedFrame?.id } : {}),
      ...(routeIndex >= 0 ? { routeIndex } : {}),
    },
    presentedSlideId:
      address.viewMode === "presentation"
        ? resolvedSlideId ?? context.activeSlideId
        : undefined,
    deckLayoutMode: address.deckLayoutMode,
    viewportAction,
  };
}
