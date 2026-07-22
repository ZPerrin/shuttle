import type { DeckLayoutMode } from "../canvas/deckLayout";

export type CanvasViewMode = "presentation";

export type CanvasAddress = {
  presentationId?: string;
  slideId?: string;
  frameId?: string;
  viewMode?: CanvasViewMode;
  deckLayoutMode?: DeckLayoutMode;
  x?: number;
  y?: number;
  scale?: number;
};

export function parseCanvasAddress(input: string): CanvasAddress {
  const params = new URLSearchParams(input.startsWith("?") ? input.slice(1) : input);
  const layoutParam = params.get("layout");
  const viewParam = params.get("view");
  const xParam = params.get("x");
  const yParam = params.get("y");
  const scaleParam = params.get("scale");
  const x = xParam === null ? undefined : Number(xParam);
  const y = yParam === null ? undefined : Number(yParam);
  const scale = scaleParam === null ? undefined : Number(scaleParam);

  return {
    presentationId: params.get("presentation") ?? undefined,
    slideId: params.get("slide") ?? undefined,
    frameId: params.get("frame") ?? undefined,
    viewMode: viewParam === "presentation" ? "presentation" : undefined,
    deckLayoutMode:
      layoutParam === "free" || layoutParam === "stack" || layoutParam === "unstacked"
        ? layoutParam
        : undefined,
    x: typeof x === "number" && Number.isFinite(x) ? x : undefined,
    y: typeof y === "number" && Number.isFinite(y) ? y : undefined,
    scale: typeof scale === "number" && Number.isFinite(scale) ? scale : undefined,
  };
}

/**
 * The scene's outward address report. Serialization lives here so the URL
 * writer (App) and the dev probe emit the identical canonical form.
 */
export type CanvasSceneAddress = {
  presentationId: string;
  deckId: string;
  slideId: string;
  frameId?: string;
  viewMode?: CanvasViewMode;
  deckLayoutMode: DeckLayoutMode;
  x: number;
  y: number;
  scale: number;
};

// Semantic params lead, coordinates trail: stripping the tail of a copied
// URL leaves a valid semantic link. `deck` is derivable from `slide` and is
// deliberately not written.
export function serializeCanvasAddress(address: CanvasSceneAddress): string {
  const params = new URLSearchParams();
  params.set("presentation", address.presentationId);
  params.set("slide", address.slideId);

  if (address.frameId) {
    params.set("frame", address.frameId);
  }

  if (address.viewMode) {
    params.set("view", address.viewMode);
  }

  params.set("layout", address.deckLayoutMode);
  params.set("x", String(Math.round(address.x)));
  params.set("y", String(Math.round(address.y)));
  params.set("scale", String(Math.round(address.scale * 100) / 100));
  return params.toString();
}
