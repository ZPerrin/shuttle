import {
  clampScale,
  focusCameraTarget,
  type CameraTarget,
  type Point,
  type Size,
  type ViewportState,
} from "../canvas/viewport";
import type { SceneDefinition } from "../scenes/types";

export type DeckLayoutMode = "free" | "stack" | "unstacked";
export type CanvasViewMode = "stage";

export type CameraFrame = {
  id: string;
  sceneId: string;
  label: string;
  target: CameraTarget;
};

export type CanvasAddress = {
  presentationId?: string;
  sceneId?: string;
  frameId?: string;
  viewMode?: CanvasViewMode;
  deckLayoutMode?: DeckLayoutMode;
  x?: number;
  y?: number;
  scale?: number;
};

type ScreenPointToCanvasPointOptions = {
  viewport: ViewportState;
  point: Point;
};

type CreateSceneOptions = {
  existingScenes: SceneDefinition[];
  viewport: ViewportState;
  attentionPoint: Point;
  title: string;
};

type FrameViewportOptions = {
  scene: SceneDefinition;
  viewport: ViewportState;
  viewportSize: Size;
  frameNumber: number;
};

type CameraTargetForSceneFrameOptions = {
  scene: SceneDefinition;
  viewportSize: Size;
  padding?: number;
};

type ViewportForSceneAtScaleOptions = {
  scene: SceneDefinition;
  viewportSize: Size;
  scale: number;
};

type CameraTargetForScenesOptions = {
  scenes: SceneDefinition[];
  viewportSize: Size;
  id: string;
  padding?: number;
};

type SceneAtScreenPointOptions = {
  scenes: SceneDefinition[];
  viewport: ViewportState;
  point: Point;
};

type ArrangeScenesAsDeckStackOptions = {
  scenes: SceneDefinition[];
  anchor?: Point;
  offset?: Point;
  leadSceneId?: string;
};

type ArrangeScenesAsDeckRowOptions = {
  scenes: SceneDefinition[];
  origin?: Point;
  gap?: number;
  orderedSceneIds?: string[];
};

type ArrangeDeckGroupsOptions = {
  scenes: SceneDefinition[];
  origin?: Point;
  leadSceneId?: string;
};

type ArrangeDeckGroupOptions = {
  scenes: SceneDefinition[];
  deckId: string;
  leadSceneId?: string;
  orderedSceneIds?: string[];
};

export const CANVAS_SLIDE_SIZE = {
  width: 960,
  height: 540,
} as const;

// Leave enough air for the route to read as connective tissue instead of a
// tiny bridge between nearly-touching cards.
export const DECK_ROW_GAP = CANVAS_SLIDE_SIZE.width / 3;

// Collapsed source decks sit far enough apart that expanding one deck cannot
// accidentally pull a neighboring deck into its route tether.
export const DECK_STACK_STRIDE = 1500;

const DECK_STACK_OFFSET = {
  x: 28,
  y: 22,
} as const;

function numberCode(input: number): string {
  return input.toString().padStart(3, "0");
}

function titleCase(input: string): string {
  return input.replace(/\b\w/g, (character) => character.toUpperCase());
}

export function frameLabelForScene(
  scene: Pick<SceneDefinition, "title">,
  frameNumber: number,
): string {
  return `${titleCase(scene.title)} frame ${numberCode(frameNumber)}`;
}

export function screenPointToCanvasPoint({ viewport, point }: ScreenPointToCanvasPointOptions): Point {
  return {
    x: Math.round(((point.x - viewport.x) / viewport.scale) * 100) / 100,
    y: Math.round(((point.y - viewport.y) / viewport.scale) * 100) / 100,
  };
}

export function createSceneAtAttention({
  existingScenes,
  viewport,
  attentionPoint,
  title,
}: CreateSceneOptions): { scene: SceneDefinition; cameraTarget: CameraTarget } {
  const center = screenPointToCanvasPoint({ viewport, point: attentionPoint });
  const sceneNumber = existingScenes.length + 1;
  const id = `scene-${numberCode(sceneNumber)}`;

  return {
    scene: {
      id,
      x: center.x - CANVAS_SLIDE_SIZE.width / 2,
      y: center.y - CANVAS_SLIDE_SIZE.height / 2,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
      title: title.trim() || `Scene ${numberCode(sceneNumber)}`,
      eyebrow: "New scene",
      body: "A canvas-native scene created at the current attention point.",
      content: "Frame it, route it, or jump back to it from the canvas address.",
    },
    cameraTarget: {
      id,
      x: center.x,
      y: center.y,
      scale: 0.9,
    },
  };
}

function asCanonicalSlide(scene: SceneDefinition): SceneDefinition {
  return {
    ...scene,
    width: CANVAS_SLIDE_SIZE.width,
    height: CANVAS_SLIDE_SIZE.height,
  };
}

export function arrangeScenesAsDeckStack({
  scenes,
  anchor = { x: 0, y: 0 },
  offset = DECK_STACK_OFFSET,
  leadSceneId,
}: ArrangeScenesAsDeckStackOptions): SceneDefinition[] {
  const orderedSceneIds = carouselSceneIdsFromLead(scenes, leadSceneId);
  const stackIndexBySceneId = new Map(
    orderedSceneIds.map((sceneId, index) => [sceneId, index] satisfies [string, number]),
  );

  return scenes.map((scene, index) => ({
    ...asCanonicalSlide(scene),
    x: anchor.x + offset.x * (stackIndexBySceneId.get(scene.id) ?? index),
    y: anchor.y + offset.y * (stackIndexBySceneId.get(scene.id) ?? index),
  }));
}

export function carouselSceneIdsFromLead(
  scenes: Pick<SceneDefinition, "id">[],
  leadSceneId?: string,
): string[] {
  if (scenes.length === 0) {
    return [];
  }

  const sceneIds = scenes.map((scene) => scene.id);
  const leadIndex = leadSceneId ? sceneIds.indexOf(leadSceneId) : -1;
  const startIndex = leadIndex >= 0 ? leadIndex : 0;

  return [...sceneIds.slice(startIndex), ...sceneIds.slice(0, startIndex)];
}

export function carouselDepthForScene(
  scenes: Pick<SceneDefinition, "id">[],
  sceneId: string,
  leadSceneId?: string,
): number {
  const orderedSceneIds = carouselSceneIdsFromLead(scenes, leadSceneId);
  const index = orderedSceneIds.indexOf(sceneId);

  return index >= 0 ? index : orderedSceneIds.length;
}

export function arrangeScenesAsDeckRow({
  scenes,
  origin = { x: 0, y: 0 },
  gap = DECK_ROW_GAP,
  orderedSceneIds,
}: ArrangeScenesAsDeckRowOptions): SceneDefinition[] {
  const sceneIds = scenes.map((scene) => scene.id);
  const idSet = new Set(sceneIds);
  const requestedOrder = orderedSceneIds?.filter((sceneId) => idSet.has(sceneId)) ?? [];
  const requestedSet = new Set(requestedOrder);
  const orderedIds = requestedOrder.length > 0
    ? [...requestedOrder, ...sceneIds.filter((sceneId) => !requestedSet.has(sceneId))]
    : sceneIds;
  const rankBySceneId = new Map(
    orderedIds.map((sceneId, index) => [sceneId, index] satisfies [string, number]),
  );

  return scenes.map((scene) => ({
    ...asCanonicalSlide(scene),
    x: origin.x + (rankBySceneId.get(scene.id) ?? 0) * (CANVAS_SLIDE_SIZE.width + gap),
    y: origin.y,
  }));
}

function scenesGroupedByDeck(scenes: SceneDefinition[]): SceneDefinition[][] {
  const groups = new Map<string, SceneDefinition[]>();

  for (const scene of scenes) {
    const key = scene.deckId ?? "__single-deck__";
    const group = groups.get(key) ?? [];

    group.push(scene);
    groups.set(key, group);
  }

  return Array.from(groups.values());
}

function frontSceneId(scenes: SceneDefinition[]): string | undefined {
  return [...scenes]
    .sort((first, second) => first.x - second.x || first.y - second.y)
    .at(0)?.id;
}

/** Arrange source decks as independently collapsed stacks on one horizontal shelf. */
export function arrangeScenesAsDeckStacks({
  scenes,
  origin = { x: 0, y: 0 },
  leadSceneId,
}: ArrangeDeckGroupsOptions): SceneDefinition[] {
  const arrangedById = new Map<string, SceneDefinition>();

  scenesGroupedByDeck(scenes).forEach((group, deckIndex) => {
    const groupLead = group.some((scene) => scene.id === leadSceneId)
      ? leadSceneId
      : frontSceneId(group);
    const arranged = arrangeScenesAsDeckStack({
      scenes: group,
      anchor: { x: origin.x, y: origin.y + deckIndex * DECK_STACK_STRIDE },
      leadSceneId: groupLead,
    });

    arranged.forEach((scene) => arrangedById.set(scene.id, scene));
  });

  return scenes.map((scene) => arrangedById.get(scene.id) ?? scene);
}

function anchorForScenes(scenes: SceneDefinition[]): Point {
  return {
    x: Math.min(...scenes.map((scene) => scene.x)),
    y: Math.min(...scenes.map((scene) => scene.y)),
  };
}

function mergeArrangedGroup(
  scenes: SceneDefinition[],
  arranged: SceneDefinition[],
): SceneDefinition[] {
  const arrangedById = new Map(arranged.map((scene) => [scene.id, scene]));

  return scenes.map((scene) => arrangedById.get(scene.id) ?? scene);
}

/** Collapse one source deck in place while leaving every other deck untouched. */
export function arrangeDeckGroupAsStack({
  scenes,
  deckId,
  leadSceneId,
}: ArrangeDeckGroupOptions): SceneDefinition[] {
  const group = scenes.filter((scene) => scene.deckId === deckId);

  if (group.length === 0) {
    return scenes;
  }

  return mergeArrangedGroup(
    scenes,
    arrangeScenesAsDeckStack({
      scenes: group,
      anchor: anchorForScenes(group),
      leadSceneId,
    }),
  );
}

/** Expand one source deck in place while leaving every other deck collapsed. */
export function arrangeDeckGroupAsRow({
  scenes,
  deckId,
  orderedSceneIds,
}: ArrangeDeckGroupOptions): SceneDefinition[] {
  const group = scenes.filter((scene) => scene.deckId === deckId);

  if (group.length === 0) {
    return scenes;
  }

  const groupIds = new Set(group.map((scene) => scene.id));
  const requestedOrder = orderedSceneIds?.filter((sceneId) => groupIds.has(sceneId)) ?? [];
  const requestedSet = new Set(requestedOrder);
  const orderedIds = requestedOrder.length > 0
    ? [...requestedOrder, ...group.map((scene) => scene.id).filter((id) => !requestedSet.has(id))]
    : carouselSceneIdsFromLead(group, frontSceneId(group));
  const scenesById = new Map(group.map((scene) => [scene.id, scene]));
  const orderedGroup = orderedIds.flatMap((sceneId) => scenesById.get(sceneId) ?? []);

  return mergeArrangedGroup(
    scenes,
    arrangeScenesAsDeckRow({ scenes: orderedGroup, origin: anchorForScenes(group) }),
  );
}

/** Expand each source deck into its own horizontal lane for spatial editing. */
export function arrangeScenesAsDeckRows({
  scenes,
  origin = { x: 0, y: 0 },
}: ArrangeDeckGroupsOptions): SceneDefinition[] {
  const arrangedById = new Map<string, SceneDefinition>();

  scenesGroupedByDeck(scenes).forEach((group, deckIndex) => {
    const arranged = arrangeScenesAsDeckRow({
      scenes: group,
      origin: {
        x: origin.x,
        y: origin.y + deckIndex * (CANVAS_SLIDE_SIZE.height + DECK_ROW_GAP),
      },
    });

    arranged.forEach((scene) => arrangedById.set(scene.id, scene));
  });

  return scenes.map((scene) => arrangedById.get(scene.id) ?? scene);
}

export function frameViewportForScene({
  scene,
  viewport,
  viewportSize,
  frameNumber,
}: FrameViewportOptions): CameraFrame {
  const id = `${scene.id}-frame-${numberCode(frameNumber)}`;
  const target = screenPointToCanvasPoint({
    viewport,
    point: {
      x: viewportSize.width / 2,
      y: viewportSize.height / 2,
    },
  });

  return {
    id,
    sceneId: scene.id,
    label: frameLabelForScene(scene, frameNumber),
    target: {
      id,
      x: target.x,
      y: target.y,
      scale: viewport.scale,
    },
  };
}

export function cameraTargetForSceneFrame({
  scene,
  viewportSize,
  padding = 32,
}: CameraTargetForSceneFrameOptions): CameraTarget {
  const availableWidth = Math.max(1, viewportSize.width - padding * 2);
  const availableHeight = Math.max(1, viewportSize.height - padding * 2);
  const scale = clampScale(Math.min(availableWidth / scene.width, availableHeight / scene.height));

  return {
    id: `${scene.id}-frame`,
    x: scene.x + scene.width / 2,
    y: scene.y + scene.height / 2,
    scale,
  };
}

export function viewportForSceneAtScale({
  scene,
  viewportSize,
  scale,
}: ViewportForSceneAtScaleOptions): ViewportState {
  return focusCameraTarget(
    {
      id: `${scene.id}-viewport`,
      x: scene.x + scene.width / 2,
      y: scene.y + scene.height / 2,
      scale,
    },
    viewportSize,
  );
}

export function cameraTargetForScenes({
  scenes,
  viewportSize,
  id,
  padding = 64,
}: CameraTargetForScenesOptions): CameraTarget {
  if (scenes.length === 0) {
    return {
      id,
      x: 0,
      y: 0,
      scale: 1,
    };
  }

  const minX = Math.min(...scenes.map((scene) => scene.x));
  const minY = Math.min(...scenes.map((scene) => scene.y));
  const maxX = Math.max(...scenes.map((scene) => scene.x + scene.width));
  const maxY = Math.max(...scenes.map((scene) => scene.y + scene.height));
  const boundsWidth = Math.max(1, maxX - minX);
  const boundsHeight = Math.max(1, maxY - minY);
  const availableWidth = Math.max(1, viewportSize.width - padding * 2);
  const availableHeight = Math.max(1, viewportSize.height - padding * 2);

  return {
    id,
    x: minX + boundsWidth / 2,
    y: minY + boundsHeight / 2,
    scale: clampScale(Math.min(availableWidth / boundsWidth, availableHeight / boundsHeight)),
  };
}

export function sceneAtScreenPoint({
  scenes,
  viewport,
  point,
}: SceneAtScreenPointOptions): SceneDefinition | undefined {
  const canvasPoint = screenPointToCanvasPoint({ viewport, point });

  return [...scenes].reverse().find((scene) => {
    return (
      canvasPoint.x >= scene.x &&
      canvasPoint.x <= scene.x + scene.width &&
      canvasPoint.y >= scene.y &&
      canvasPoint.y <= scene.y + scene.height
    );
  });
}

export function appendFrameToRoute(routeFrameIds: string[], frameId: string): string[] {
  if (routeFrameIds.includes(frameId)) {
    return routeFrameIds;
  }

  return [...routeFrameIds, frameId];
}

export function moveFrameInRoute(
  routeFrameIds: string[],
  frameId: string,
  direction: -1 | 1,
): string[] {
  const index = routeFrameIds.indexOf(frameId);
  const nextIndex = index + direction;

  if (index === -1 || nextIndex < 0 || nextIndex >= routeFrameIds.length) {
    return routeFrameIds;
  }

  const next = [...routeFrameIds];
  next[index] = next[nextIndex];
  next[nextIndex] = frameId;

  return next;
}

export function removeFrameFromRoute(routeFrameIds: string[], frameId: string): string[] {
  if (!routeFrameIds.includes(frameId)) {
    return routeFrameIds;
  }

  return routeFrameIds.filter((id) => id !== frameId);
}

export function insertFrameInRoute(
  routeFrameIds: string[],
  frameId: string,
  index: number,
): string[] {
  if (routeFrameIds.includes(frameId)) {
    return routeFrameIds;
  }

  const clamped = Math.max(0, Math.min(index, routeFrameIds.length));

  return [...routeFrameIds.slice(0, clamped), frameId, ...routeFrameIds.slice(clamped)];
}

/**
 * Where the active route index lands after removing a stop: unaffected when
 * the removal was later, shifted when earlier, clamped to the next survivor
 * when the active stop itself was removed.
 */
export function routeIndexAfterRemoval(
  removedIndex: number,
  activeIndex: number,
  nextLength: number,
): number {
  if (removedIndex > activeIndex) {
    return activeIndex;
  }

  if (removedIndex < activeIndex) {
    return activeIndex - 1;
  }

  return Math.max(0, Math.min(activeIndex, nextLength - 1));
}

export type RouteSlot = {
  sceneId: string;
  x: number;
  y: number;
};

type RouteSlotsForScenesOptions = {
  scenes: SceneDefinition[];
  routeSceneIds: string[];
};

type PreviewDeckOrderOptions = {
  slots: RouteSlot[];
  draggedSceneId: string;
  dragPosition: Point;
};

type ReseatScenesForOrderOptions = {
  scenes: SceneDefinition[];
  slots: RouteSlot[];
  orderedSceneIds: string[];
};

/**
 * Slots are the deck's stable geometry: the positions of routed scenes,
 * indexed by route order. Reordering permutes which scene occupies which
 * slot; the slot set itself never moves.
 */
export function routeSlotsForScenes({ scenes, routeSceneIds }: RouteSlotsForScenesOptions): RouteSlot[] {
  const scenesById = new Map(scenes.map((scene) => [scene.id, scene]));

  return routeSceneIds.flatMap((sceneId) => {
    const scene = scenesById.get(sceneId);

    return scene ? [{ sceneId, x: scene.x, y: scene.y }] : [];
  });
}

/**
 * Order by x (y tiebreak) with the dragged scene at its live position.
 * Deck slot constellations are x-monotonic today, so x-order equals route
 * order; revisit the projection when decks stop being row-ish.
 */
export function previewDeckOrder({ slots, draggedSceneId, dragPosition }: PreviewDeckOrderOptions): string[] {
  if (!slots.some((slot) => slot.sceneId === draggedSceneId)) {
    return slots.map((slot) => slot.sceneId);
  }

  return slots
    .map((slot) =>
      slot.sceneId === draggedSceneId
        ? { sceneId: slot.sceneId, x: dragPosition.x, y: dragPosition.y }
        : slot,
    )
    .sort((first, second) => first.x - second.x || first.y - second.y)
    .map((entry) => entry.sceneId);
}

export function reseatScenesForOrder({ scenes, slots, orderedSceneIds }: ReseatScenesForOrderOptions): SceneDefinition[] {
  const slotBySceneId = new Map<string, RouteSlot>();

  orderedSceneIds.forEach((sceneId, index) => {
    const slot = slots[index];

    if (slot) {
      slotBySceneId.set(sceneId, slot);
    }
  });

  return scenes.map((scene) => {
    const slot = slotBySceneId.get(scene.id);

    if (!slot || (scene.x === slot.x && scene.y === slot.y)) {
      return scene;
    }

    return { ...scene, x: slot.x, y: slot.y };
  });
}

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
    sceneId: params.get("scene") ?? undefined,
    frameId: params.get("frame") ?? undefined,
    viewMode: viewParam === "stage" ? "stage" : undefined,
    deckLayoutMode:
      layoutParam === "free" || layoutParam === "stack" || layoutParam === "unstacked"
        ? layoutParam
        : undefined,
    x: typeof x === "number" && Number.isFinite(x) ? x : undefined,
    y: typeof y === "number" && Number.isFinite(y) ? y : undefined,
    scale: typeof scale === "number" && Number.isFinite(scale) ? scale : undefined,
  };
}
