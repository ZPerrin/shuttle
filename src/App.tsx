import {
  isValidElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { CommandPalette } from "./app/CommandPalette";
import {
  filterGlobalSlides,
  GlobalSlideSearch,
  type GlobalSlideSearchItem,
} from "./app/GlobalSlideSearch";
import { commandForKeyboardEvent } from "./app/keymap";
import { SummonSurface, type SummonKind } from "./app/SummonSurface";
import { WorkbenchChrome } from "./app/WorkbenchChrome";
import { clearSearchHighlights, syncSearchHighlights } from "./app/searchHighlights";
import type { CommandId } from "./app/commands";
import {
  getWriteBackStatus,
  initWriteBack,
  isWriteBackConnected,
  persistDeckLayout,
  subscribeWriteBackStatus,
} from "./persistence/deckWriteBack";
import { serializeDeckLayout } from "./workbench/deckLayout";
import { CanvasPlane } from "./canvas/CanvasPlane";
import { gridForViewport } from "./canvas/grid";
import { focusCameraTarget, type Point } from "./canvas/viewport";
import {
  computeZoomScale,
  useViewportController,
  type FocusOptions,
} from "./canvas/useViewportController";
import type { CameraTarget } from "./canvas/viewport";
import { PresentationStage } from "./renderers/PresentationStage";
import {
  DEFAULT_DECK_ID,
  EXPORTED_DECK_ID,
  getDeck,
  getRegisteredDecks,
} from "./decks/registry";
import { composeGlobalStage, GLOBAL_STAGE_ID } from "./decks/globalStage";
import type { Deck } from "./decks/types";
import type { SceneDefinition } from "./scenes/types";
import {
  appendFrameToRoute,
  arrangeDeckGroupAsRow,
  arrangeDeckGroupAsStack,
  arrangeScenesAsDeckRow,
  arrangeScenesAsDeckStack,
  arrangeScenesAsDeckStacks,
  cameraTargetForSceneFrame,
  cameraTargetForScenes,
  createSceneAtAttention,
  frameLabelForScene,
  insertFrameInRoute,
  moveFrameInRoute,
  parseCanvasAddress,
  removeFrameFromRoute,
  reseatScenesForOrder,
  routeIndexAfterRemoval,
  routeSlotsForScenes,
  sceneAtScreenPoint,
  viewportForSceneAtScale,
  type CameraFrame,
  type DeckLayoutMode,
} from "./workbench/canvasModel";

const DEFAULT_OVERVIEW_SCALE = 0.5;
const WORKBENCH_CHROME_SAFE_AREA = 200;
// A drag emits a viewport change per pointer tick. Writing history on each one
// trips Safari's ~100-writes-per-10s cap, which throws and unmounts the app.
// Coalesce the URL sync with a trailing debounce so a drag lands one write.
const URL_SYNC_DEBOUNCE_MS = 150;

function viewportCenter() {
  return {
    x: window.innerWidth / 2,
    y: window.innerHeight / 2,
  };
}

function viewportSize() {
  return {
    width: window.innerWidth,
    height: window.innerHeight,
  };
}

function canvasViewportSize() {
  return {
    width: window.innerWidth,
    height: Math.max(1, window.innerHeight - WORKBENCH_CHROME_SAFE_AREA),
  };
}

function searchPreviewViewportSize() {
  return {
    width: window.innerWidth <= 720 ? window.innerWidth : Math.max(1, window.innerWidth - 480),
    height: Math.max(1, window.innerHeight - WORKBENCH_CHROME_SAFE_AREA),
  };
}

function sceneCenter(scene: SceneDefinition) {
  return {
    x: scene.x + scene.width / 2,
    y: scene.y + scene.height / 2,
  };
}

function searchableText(value: ReactNode): string {
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  if (Array.isArray(value)) {
    return value.map(searchableText).join(" ");
  }

  if (isValidElement<{ children?: ReactNode }>(value)) {
    return searchableText(value.props.children);
  }

  return "";
}

function viewportPreservingScenePosition({
  beforeScene,
  afterScene,
  viewport,
}: {
  beforeScene?: SceneDefinition;
  afterScene?: SceneDefinition;
  viewport: { x: number; y: number; scale: number };
}) {
  if (!beforeScene || !afterScene) {
    return viewport;
  }

  const beforeCenter = sceneCenter(beforeScene);
  const afterCenter = sceneCenter(afterScene);
  const screenPoint = {
    x: viewport.x + beforeCenter.x * viewport.scale,
    y: viewport.y + beforeCenter.y * viewport.scale,
  };

  return {
    x: screenPoint.x - afterCenter.x * viewport.scale,
    y: screenPoint.y - afterCenter.y * viewport.scale,
    scale: viewport.scale,
  };
}

function layoutScenesForDeckMode({
  scenes,
  mode,
  leadSceneId,
  orderedSceneIds,
}: {
  scenes: SceneDefinition[];
  mode: DeckLayoutMode;
  leadSceneId?: string;
  orderedSceneIds?: string[];
}) {
  const isGlobalStage = scenes.some((scene) => scene.deckId);
  const targetDeckId = leadSceneId
    ? scenes.find((scene) => scene.id === leadSceneId)?.deckId
    : undefined;

  if (mode === "stack") {
    if (isGlobalStage) {
      return targetDeckId
        ? arrangeDeckGroupAsStack({ scenes, deckId: targetDeckId, leadSceneId })
        : arrangeScenesAsDeckStacks({ scenes, leadSceneId });
    }

    return arrangeScenesAsDeckStack({ scenes, leadSceneId });
  }

  if (mode === "unstacked") {
    return isGlobalStage && targetDeckId
      ? arrangeDeckGroupAsRow({ scenes, deckId: targetDeckId, orderedSceneIds })
      : arrangeScenesAsDeckRow({ scenes, orderedSceneIds });
  }

  return scenes;
}

function cameraTargetsForScenes(scenes: SceneDefinition[], size: { width: number; height: number }) {
  return scenes.map((scene) => {
    const target = cameraTargetForSceneFrame({
      scene,
      viewportSize: size,
      padding: 64,
    });

    return {
      ...target,
      id: scene.id,
    };
  });
}

function framesForScenes(
  frames: CameraFrame[],
  scenesById: Map<string, SceneDefinition>,
  size: { width: number; height: number },
) {
  return frames.map((frame) => {
    const scene = scenesById.get(frame.sceneId);

    if (!scene) {
      return frame;
    }

    const target = cameraTargetForSceneFrame({
      scene,
      viewportSize: size,
      padding: 64,
    });

    return {
      ...frame,
      target: {
        ...target,
        id: frame.id,
      },
    };
  });
}

function framesForDeck(deck: Deck): CameraFrame[] {
  const targetsById = new Map(deck.cameraTargets.map((target) => [target.id, target]));
  // The deck's declared route drives frame order; targets it does not
  // mention keep their own order at the end.
  const routedIds = deck.route.filter((sceneId) => targetsById.has(sceneId));
  const unroutedIds = deck.cameraTargets
    .map((target) => target.id)
    .filter((sceneId) => !routedIds.includes(sceneId));

  return [...routedIds, ...unroutedIds].map((sceneId) => {
    const target = targetsById.get(sceneId)!;
    const scene = deck.scenes.find((candidate) => candidate.id === sceneId);
    const frameId = `${sceneId}-frame-001`;

    return {
      id: frameId,
      sceneId,
      label: scene ? frameLabelForScene(scene, 1) : `${sceneId} frame 001`,
      target: {
        ...target,
        id: frameId,
      },
    };
  });
}

function replaceFrameGroupInRoute(
  routeFrameIds: string[],
  currentGroupFrameIds: string[],
  nextGroupFrameIds: string[],
): string[] {
  if (currentGroupFrameIds.length === 0) {
    return [...routeFrameIds, ...nextGroupFrameIds];
  }

  const currentSet = new Set(currentGroupFrameIds);
  const lastGroupIndex = Math.max(...currentGroupFrameIds.map((frameId) => routeFrameIds.indexOf(frameId)));
  const next: string[] = [];
  let replacementIndex = 0;

  routeFrameIds.forEach((frameId, index) => {
    if (!currentSet.has(frameId)) {
      next.push(frameId);
      return;
    }

    if (replacementIndex < nextGroupFrameIds.length) {
      next.push(nextGroupFrameIds[replacementIndex]);
      replacementIndex += 1;
    }

    if (index === lastGroupIndex) {
      next.push(...nextGroupFrameIds.slice(replacementIndex));
    }
  });

  return next;
}

export function App({ deck: injectedDeck }: { deck?: Deck } = {}) {
  const registeredDecks = useMemo(() => getRegisteredDecks(), []);
  const activeDeck = useMemo(
    () => {
      if (injectedDeck) {
        return injectedDeck;
      }

      if (EXPORTED_DECK_ID) {
        return getDeck(EXPORTED_DECK_ID) ?? getDeck(DEFAULT_DECK_ID)!;
      }

      return composeGlobalStage(registeredDecks);
    },
    [injectedDeck, registeredDecks],
  );
  const initialLayoutMode: DeckLayoutMode = activeDeck.id === GLOBAL_STAGE_ID ? "stack" : "free";
  const initialViewport = useMemo(() => {
    if (activeDeck.id !== GLOBAL_STAGE_ID) {
      return undefined;
    }

    const size = canvasViewportSize();

    return focusCameraTarget(
      cameraTargetForScenes({
        scenes: activeDeck.scenes,
        viewportSize: size,
        id: "global-stage-overview",
        padding: 96,
      }),
      size,
    );
  }, [activeDeck]);
  const { viewport, actions, setViewportImmediately } = useViewportController(initialViewport);
  const initialFrames = useMemo(() => framesForDeck(activeDeck), [activeDeck]);
  const [scenes, setScenes] = useState(activeDeck.scenes);
  const [cameraTargets, setCameraTargets] = useState(activeDeck.cameraTargets);
  const [frames, setFrames] = useState(initialFrames);
  const [routeFrameIds, setRouteFrameIds] = useState(() => {
    const routedSceneIds = new Set(activeDeck.route);

    return initialFrames
      .filter((frame) => routedSceneIds.has(frame.sceneId))
      .map((frame) => frame.id);
  });
  const [isChromeVisible, setChromeVisible] = useState(true);
  const [isPaletteOpen, setPaletteOpen] = useState(false);
  const [isGlobalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState("");
  const [summon, setSummon] = useState<SummonKind | null>(null);
  const [deckLayoutMode, setDeckLayoutMode] = useState<DeckLayoutMode>(initialLayoutMode);
  const [activeSceneId, setActiveSceneId] = useState(initialFrames[0]?.sceneId ?? activeDeck.scenes[0].id);
  const initialSourceDeckId = activeDeck.scenes.find(
    (scene) => scene.id === (initialFrames[0]?.sceneId ?? activeDeck.scenes[0].id),
  )?.deckId ?? activeDeck.id;
  const [activeSourceDeckId, setActiveSourceDeckId] = useState(initialSourceDeckId);
  const [hoveredDeckId, setHoveredDeckId] = useState<string | null>(null);
  const [expandedDeckId, setExpandedDeckId] = useState<string | null>(null);
  const [activeFrameId, setActiveFrameId] = useState<string | undefined>(initialFrames[0]?.id);
  const [activeRouteIndex, setActiveRouteIndex] = useState(0);
  const [stagedSceneId, setStagedSceneId] = useState<string | null>(null);
  const attentionPointRef = useRef(viewportCenter());
  const hasAppliedInitialAddress = useRef(false);
  const previousOverviewScaleRef = useRef<number | null>(null);
  const persistStatus = useSyncExternalStore(subscribeWriteBackStatus, getWriteBackStatus);
  // deckId -> serialized layout at connect time or last handed to the writer,
  // so an unedited deck never gains a sidecar.
  const lastQueuedLayoutsRef = useRef(new Map<string, string>());
  const persistableDecks = useMemo(
    () => (activeDeck.id === GLOBAL_STAGE_ID ? registeredDecks : [activeDeck]),
    [activeDeck, registeredDecks],
  );

  /**
   * The single write-back fan-out: every route commit hands its next route
   * here; each deck whose sidecar projection changed goes to the debounced
   * writer. Frames never change scene identity, so current frames are safe
   * for every commit shape.
   */
  const syncDeckLayouts = useCallback(
    (nextRouteFrameIds: string[]) => {
      if (!isWriteBackConnected()) {
        return;
      }

      for (const deck of persistableDecks) {
        const layout = serializeDeckLayout({
          deck,
          frames,
          routeFrameIds: nextRouteFrameIds,
        });
        const serialized = JSON.stringify(layout);

        if (lastQueuedLayoutsRef.current.get(deck.id) === serialized) {
          continue;
        }

        lastQueuedLayoutsRef.current.set(deck.id, serialized);
        persistDeckLayout(deck.id, layout);
      }
    },
    [frames, persistableDecks],
  );

  // Probe the dev server once at mount: served by the workbench dev server
  // means persistence is on from the first frame; a static build stays
  // view-only. The baseline is the loaded composition, so what is already
  // on the canvas is not an edit and unedited decks never gain sidecars.
  useEffect(() => {
    let cancelled = false;

    void initWriteBack().then((enabled) => {
      if (!enabled || cancelled) {
        return;
      }

      lastQueuedLayoutsRef.current = new Map(
        persistableDecks.map((deck) => [
          deck.id,
          JSON.stringify(serializeDeckLayout({ deck, frames, routeFrameIds })),
        ]),
      );
    });

    return () => {
      cancelled = true;
    };
    // Mount-only: the closure's frames/routeFrameIds are the loaded state,
    // which is exactly what the baseline should capture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setAttentionPoint = useCallback((point: { x: number; y: number }) => {
    attentionPointRef.current = point;
  }, []);

  const cameraTargetsById = useMemo(() => {
    return new Map(cameraTargets.map((target) => [target.id, target] satisfies [string, CameraTarget]));
  }, [cameraTargets]);

  const framesById = useMemo(() => {
    return new Map(frames.map((frame) => [frame.id, frame] satisfies [string, CameraFrame]));
  }, [frames]);

  const routedSceneIdsByDeck = useMemo(() => {
    const ordered = new Map<string, string[]>();

    for (const frameId of routeFrameIds) {
      const sceneId = framesById.get(frameId)?.sceneId;
      const deckId = sceneId ? scenes.find((scene) => scene.id === sceneId)?.deckId : undefined;

      if (sceneId && deckId) {
        ordered.set(deckId, [...(ordered.get(deckId) ?? []), sceneId]);
      }
    }

    return ordered;
  }, [framesById, routeFrameIds, scenes]);

  const framedSceneIds = useMemo(() => {
    return Array.from(new Set(frames.map((frame) => frame.sceneId)));
  }, [frames]);

  const framesBySceneId = useMemo(() => {
    return new Map(frames.map((frame) => [frame.sceneId, frame] satisfies [string, CameraFrame]));
  }, [frames]);

  const stagedScene = useMemo(() => {
    return stagedSceneId
      ? scenes.find((scene) => scene.id === stagedSceneId)
      : undefined;
  }, [scenes, stagedSceneId]);

  useEffect(() => {
    if (!isGlobalSearchOpen) {
      clearSearchHighlights();
      return;
    }

    syncSearchHighlights(activeSceneId, globalSearchQuery);

    return clearSearchHighlights;
  }, [activeSceneId, globalSearchQuery, isGlobalSearchOpen, scenes]);
  const contextualDeckId = hoveredDeckId ?? activeSourceDeckId;
  const contextualDeck = useMemo(
    () => registeredDecks.find((deck) => deck.id === contextualDeckId),
    [contextualDeckId, registeredDecks],
  );
  const contextualScenes = useMemo(
    () => scenes.filter((scene) => (scene.deckId ?? activeDeck.id) === contextualDeckId),
    [activeDeck.id, contextualDeckId, scenes],
  );
  const contextualSceneIndex = Math.max(
    0,
    contextualScenes.findIndex((scene) => scene.id === activeSceneId),
  );
  const contextualLayoutMode: DeckLayoutMode = activeDeck.id === GLOBAL_STAGE_ID
    ? expandedDeckId === contextualDeckId
      ? "unstacked"
      : "stack"
    : deckLayoutMode;
  const globalSearchSlides = useMemo<GlobalSlideSearchItem[]>(() => {
    const sourceDecks = activeDeck.id === GLOBAL_STAGE_ID ? registeredDecks : [activeDeck];

    return scenes.map((scene) => {
      const sourceDeck = sourceDecks.find((deck) => deck.id === (scene.deckId ?? activeDeck.id));
      const sourceScenes = sourceDeck?.scenes ?? scenes;
      const sourceIndex = sourceScenes.findIndex((candidate) => candidate.id === scene.id);

      return {
        sceneId: scene.id,
        title: scene.title,
        deckId: sourceDeck?.id ?? scene.deckId ?? activeDeck.id,
        deckTitle: sourceDeck?.title ?? activeDeck.title,
        slideIndex: sourceIndex >= 0 ? sourceIndex : 0,
        slideTotal: sourceScenes.length,
        searchableText: [
          searchableText(scene.eyebrow),
          searchableText(scene.body),
          searchableText(scene.accent),
          searchableText(scene.content),
          scene.searchText,
        ].join(" "),
      };
    });
  }, [activeDeck, registeredDecks, scenes]);
  const globalSearchHasMatches = useMemo(
    () => filterGlobalSlides(globalSearchSlides, globalSearchQuery).length > 0,
    [globalSearchQuery, globalSearchSlides],
  );
  const canvasActiveSceneId =
    isGlobalSearchOpen && globalSearchQuery.trim() && !globalSearchHasMatches
      ? undefined
      : activeSceneId;

  const layoutModeForScene = useCallback(
    (sceneId: string): DeckLayoutMode => {
      const scene = scenes.find((candidate) => candidate.id === sceneId);

      if (!scene?.deckId || activeDeck.id !== GLOBAL_STAGE_ID) {
        return deckLayoutMode;
      }

      return expandedDeckId === scene.deckId ? "unstacked" : "stack";
    },
    [activeDeck.id, deckLayoutMode, expandedDeckId, scenes],
  );

  const previewGlobalSearchScene = useCallback(
    (sceneId: string) => {
      const scene = scenes.find((candidate) => candidate.id === sceneId);

      if (!scene) {
        return;
      }

      const size = searchPreviewViewportSize();
      const modelSize = viewportSize();
      let nextScenes = scenes;

      if (activeDeck.id === GLOBAL_STAGE_ID && scene.deckId) {
        if (expandedDeckId && expandedDeckId !== scene.deckId) {
          const priorLeadId = scenes.find(
            (candidate) => candidate.id === activeSceneId && candidate.deckId === expandedDeckId,
          )?.id;
          nextScenes = arrangeDeckGroupAsStack({
            scenes: nextScenes,
            deckId: expandedDeckId,
            leadSceneId: priorLeadId,
          });
        }

        if (expandedDeckId !== scene.deckId) {
          nextScenes = arrangeDeckGroupAsRow({
            scenes: nextScenes,
            deckId: scene.deckId,
            orderedSceneIds: routedSceneIdsByDeck.get(scene.deckId),
          });
        }

        setExpandedDeckId(scene.deckId);
      } else if (layoutModeForScene(sceneId) === "stack") {
        nextScenes = layoutScenesForDeckMode({ scenes, mode: "stack", leadSceneId: sceneId });
      }
      const nextScenesById = new Map(nextScenes.map((candidate) => [candidate.id, candidate]));
      const targetScene = nextScenesById.get(sceneId) ?? scene;
      const frame = framesBySceneId.get(sceneId);
      const routeIndex = frame ? routeFrameIds.indexOf(frame.id) : -1;

      if (nextScenes !== scenes) {
        setScenes(nextScenes);
        setCameraTargets(cameraTargetsForScenes(nextScenes, modelSize));
        setFrames((current) => framesForScenes(current, nextScenesById, modelSize));
      }

      setStagedSceneId(null);
      setHoveredDeckId(null);
      setActiveSceneId(sceneId);
      setActiveSourceDeckId(scene.deckId ?? activeDeck.id);
      setActiveFrameId(frame?.id);
      if (routeIndex >= 0) {
        setActiveRouteIndex(routeIndex);
      }

      actions.focus(
        cameraTargetForSceneFrame({ scene: targetScene, viewportSize: size, padding: 72 }),
        size,
      );
    },
    [
      actions,
      activeDeck.id,
      activeSceneId,
      expandedDeckId,
      framesBySceneId,
      layoutModeForScene,
      routeFrameIds,
      routedSceneIdsByDeck,
      scenes,
    ],
  );

  const updateGlobalSearchQuery = useCallback((query: string) => {
    // Clear synchronously so a zero-result edit cannot leave the previous
    // browser highlight painted until another scene preview occurs.
    clearSearchHighlights();
    setGlobalSearchQuery(query);
  }, []);

  /**
   * Re-arrange the deck stack around a lead scene and sync scenes, camera
   * targets, and frames to the new arrangement. Returns the rearranged lead
   * scene so callers can reframe the camera on it.
   */
  const restackAroundScene = useCallback(
    (leadSceneId: string) => {
      const size = viewportSize();
      const nextScenes = layoutScenesForDeckMode({ scenes, mode: "stack", leadSceneId });
      const nextScenesById = new Map(nextScenes.map((scene) => [scene.id, scene]));

      setScenes(nextScenes);
      setCameraTargets(cameraTargetsForScenes(nextScenes, size));
      setFrames((current) => framesForScenes(current, nextScenesById, size));

      return { scene: nextScenesById.get(leadSceneId), size };
    },
    [scenes],
  );

  const stageScene = useCallback(
    (scene: SceneDefinition) => {
      const frame = frames.find((candidate) => candidate.sceneId === scene.id);
      const routeIndex = frame ? routeFrameIds.indexOf(frame.id) : -1;

      setActiveSceneId(scene.id);
      setActiveSourceDeckId(scene.deckId ?? activeDeck.id);
      setActiveFrameId(frame?.id);
      setStagedSceneId(scene.id);

      if (routeIndex >= 0) {
        setActiveRouteIndex(routeIndex);
      }
    },
    [activeDeck.id, frames, routeFrameIds],
  );

  const stageSceneFromCanvas = useCallback(
    (sceneId: string) => {
      const scene = scenes.find((candidate) => candidate.id === sceneId);

      if (!scene) {
        return;
      }

      // Keep the map scale the user chose, but center the camera behind the
      // fullscreen stage so dismissing it returns to this card in context.
      setViewportImmediately(
        viewportForSceneAtScale({
          scene,
          scale: viewport.scale,
          viewportSize: viewportSize(),
        }),
      );
      stageScene(scene);
    },
    [scenes, setViewportImmediately, stageScene, viewport.scale],
  );

  const focusRouteFrameByIndex = useCallback(
    (nextIndex: number) => {
      const total = routeFrameIds.length;

      if (total === 0) {
        return;
      }

      const normalizedIndex = ((nextIndex % total) + total) % total;
      const nextFrameId = routeFrameIds[normalizedIndex];
      const frame = framesById.get(nextFrameId);

      if (!frame) {
        return;
      }

      setActiveRouteIndex(normalizedIndex);
      setActiveFrameId(frame.id);
      setActiveSceneId(frame.sceneId);
      const frameDeckId = scenes.find((scene) => scene.id === frame.sceneId)?.deckId;

      if (frameDeckId) {
        setActiveSourceDeckId(frameDeckId);
      }

      if (stagedSceneId) {
        setStagedSceneId(frame.sceneId);
      }

      if (layoutModeForScene(frame.sceneId) === "stack") {
        const { scene, size } = restackAroundScene(frame.sceneId);

        if (stagedSceneId && scene) {
          setViewportImmediately(
            viewportForSceneAtScale({
              scene,
              scale: viewport.scale,
              viewportSize: size,
            }),
          );
        }
        return;
      }

      actions.focus({ ...frame.target, scale: viewport.scale }, viewportSize());
    },
    [
      actions,
      framesById,
      layoutModeForScene,
      restackAroundScene,
      routeFrameIds,
      scenes,
      setViewportImmediately,
      stagedSceneId,
      viewport.scale,
    ],
  );

  const focusSceneById = useCallback(
    (sceneId: string, scale?: number, focusOptions?: FocusOptions) => {
      const target = cameraTargetsById.get(sceneId);

      if (!target) {
        return;
      }

      setStagedSceneId(null);
      setActiveSceneId(sceneId);
      const sourceDeckId = scenes.find((scene) => scene.id === sceneId)?.deckId;

      if (sourceDeckId) {
        setActiveSourceDeckId(sourceDeckId);
      }
      setActiveFrameId(undefined);

      if (layoutModeForScene(sceneId) === "stack") {
        const { scene, size } = restackAroundScene(sceneId);

        if (scene) {
          setViewportImmediately(
            viewportForSceneAtScale({
              scene,
              scale: scale ?? viewport.scale,
              viewportSize: size,
            }),
          );
        }
        return;
      }

      actions.focus({ ...target, scale: scale ?? target.scale }, viewportSize(), focusOptions);
    },
    [
      actions,
      cameraTargetsById,
      layoutModeForScene,
      restackAroundScene,
      scenes,
      setViewportImmediately,
      viewport.scale,
    ],
  );

  const focusFrameById = useCallback(
    (frameId: string, scale?: number, focusOptions?: FocusOptions) => {
      const frame = framesById.get(frameId);

      if (!frame) {
        return;
      }

      const routeIndex = routeFrameIds.indexOf(frameId);

      setStagedSceneId(null);
      setActiveSceneId(frame.sceneId);
      const sourceDeckId = scenes.find((scene) => scene.id === frame.sceneId)?.deckId;

      if (sourceDeckId) {
        setActiveSourceDeckId(sourceDeckId);
      }
      setActiveFrameId(frame.id);
      setActiveRouteIndex(routeIndex >= 0 ? routeIndex : activeRouteIndex);

      if (layoutModeForScene(frame.sceneId) === "stack") {
        const { scene, size } = restackAroundScene(frame.sceneId);

        if (scene) {
          setViewportImmediately(
            viewportForSceneAtScale({
              scene,
              scale: scale ?? viewport.scale,
              viewportSize: size,
            }),
          );
        }
        return;
      }

      actions.focus(
        {
          ...frame.target,
          scale: scale ?? frame.target.scale,
        },
        viewportSize(),
        focusOptions,
      );
    },
    [
      actions,
      activeRouteIndex,
      framesById,
      layoutModeForScene,
      restackAroundScene,
      routeFrameIds,
      scenes,
      setViewportImmediately,
      viewport.scale,
    ],
  );

  const createScene = useCallback(
    (title: string) => {
      const { scene, cameraTarget } = createSceneAtAttention({
        existingScenes: scenes,
        viewport,
        attentionPoint: attentionPointRef.current,
        title,
      });

      setScenes((current) => [...current, scene]);
      setCameraTargets((current) => [...current, cameraTarget]);
      setStagedSceneId(null);
      setActiveSceneId(scene.id);
      setActiveFrameId(undefined);
      setDeckLayoutMode("free");
      setSummon(null);
      actions.focus(cameraTarget, viewportSize());
    },
    [actions, scenes, viewport],
  );

  const toggleFrameFocus = useCallback(() => {
    if (stagedSceneId) {
      setStagedSceneId(null);
      return;
    }

    const activeScene = scenes.find((candidate) => candidate.id === activeSceneId);
    const sceneUnderPointer = sceneAtScreenPoint({
      scenes,
      viewport,
      point: attentionPointRef.current,
    });
    const scene = layoutModeForScene(activeSceneId) === "stack"
      ? activeScene
      : sceneUnderPointer ?? activeScene;

    if (!scene) {
      return;
    }

    stageScene(scene);
  }, [
    activeSceneId,
    layoutModeForScene,
    scenes,
    stageScene,
    stagedSceneId,
    viewport,
  ]);

  const appendCurrentFrameToRoute = useCallback(() => {
    if (!activeFrameId) {
      return;
    }

    const next = appendFrameToRoute(routeFrameIds, activeFrameId);

    if (next === routeFrameIds) {
      return;
    }

    setRouteFrameIds(next);
    setActiveRouteIndex(next.indexOf(activeFrameId));
    syncDeckLayouts(next);
  }, [activeFrameId, routeFrameIds, syncDeckLayouts]);

  /**
   * The one reorder path: permute the route, re-seat every routed scene onto
   * the slot matching its new index, recompute targets and frames, and keep
   * the active frame's identity. The camera never moves on a reorder.
   */
  const applyRouteFrameOrder = useCallback(
    (nextRouteFrameIds: string[]) => {
      if (
        nextRouteFrameIds.length === routeFrameIds.length &&
        nextRouteFrameIds.every((frameId, index) => frameId === routeFrameIds[index])
      ) {
        return;
      }

      const sceneIdForFrame = (frameId: string) => framesById.get(frameId)?.sceneId;
      const currentSceneOrder = routeFrameIds.flatMap((frameId) => sceneIdForFrame(frameId) ?? []);
      const nextSceneOrder = nextRouteFrameIds.flatMap((frameId) => sceneIdForFrame(frameId) ?? []);
      const slots = routeSlotsForScenes({ scenes, routeSceneIds: currentSceneOrder });
      const nextScenes = reseatScenesForOrder({ scenes, slots, orderedSceneIds: nextSceneOrder });
      const nextScenesById = new Map(nextScenes.map((scene) => [scene.id, scene]));
      const size = viewportSize();

      setScenes(nextScenes);
      setCameraTargets(cameraTargetsForScenes(nextScenes, size));
      setFrames((current) => framesForScenes(current, nextScenesById, size));
      setRouteFrameIds(nextRouteFrameIds);
      syncDeckLayouts(nextRouteFrameIds);

      const activeStopId =
        activeFrameId && nextRouteFrameIds.includes(activeFrameId)
          ? activeFrameId
          : routeFrameIds[activeRouteIndex];
      const nextActiveIndex = activeStopId ? nextRouteFrameIds.indexOf(activeStopId) : -1;

      if (nextActiveIndex >= 0) {
        setActiveRouteIndex(nextActiveIndex);
      }
    },
    [activeFrameId, activeRouteIndex, framesById, routeFrameIds, scenes, syncDeckLayouts],
  );

  const moveRouteStop = useCallback(
    (frameId: string, direction: -1 | 1) => {
      applyRouteFrameOrder(moveFrameInRoute(routeFrameIds, frameId, direction));
    },
    [applyRouteFrameOrder, routeFrameIds],
  );

  const applyDeckOrder = useCallback(
    (orderedSceneIds: string[]) => {
      const sourceDeckId = scenes.find((scene) => scene.id === orderedSceneIds[0])?.deckId;

      if (sourceDeckId) {
        const currentSceneOrder = routeFrameIds.flatMap((frameId) => {
          const sceneId = framesById.get(frameId)?.sceneId;

          return sceneId && scenes.find((scene) => scene.id === sceneId)?.deckId === sourceDeckId
            ? [sceneId]
            : [];
        });
        const currentGroupFrameIds = currentSceneOrder.flatMap(
          (sceneId) => framesBySceneId.get(sceneId)?.id ?? [],
        );
        const nextGroupFrameIds = orderedSceneIds.flatMap(
          (sceneId) => framesBySceneId.get(sceneId)?.id ?? [],
        );
        const slots = routeSlotsForScenes({ scenes, routeSceneIds: currentSceneOrder });
        const nextScenes = reseatScenesForOrder({ scenes, slots, orderedSceneIds });
        const nextScenesById = new Map(nextScenes.map((scene) => [scene.id, scene]));
        const nextRoute = replaceFrameGroupInRoute(
          routeFrameIds,
          currentGroupFrameIds,
          nextGroupFrameIds,
        );
        const size = viewportSize();

        setScenes(nextScenes);
        setCameraTargets(cameraTargetsForScenes(nextScenes, size));
        setFrames((current) => framesForScenes(current, nextScenesById, size));
        setRouteFrameIds(nextRoute);
        syncDeckLayouts(nextRoute);

        if (activeFrameId) {
          setActiveRouteIndex(Math.max(0, nextRoute.indexOf(activeFrameId)));
        }
        return;
      }

      applyRouteFrameOrder(
        orderedSceneIds.flatMap((sceneId) => framesBySceneId.get(sceneId)?.id ?? []),
      );
    },
    [
      activeFrameId,
      applyRouteFrameOrder,
      framesById,
      framesBySceneId,
      routeFrameIds,
      scenes,
      syncDeckLayouts,
    ],
  );

  const repositionScene = useCallback(
    (sceneId: string, position: Point) => {
      const movedScene = scenes.find((scene) => scene.id === sceneId);

      if (!movedScene) {
        return;
      }

      const movesCollapsedDeck = Boolean(
        movedScene.deckId && expandedDeckId !== movedScene.deckId,
      );
      const dx = position.x - movedScene.x;
      const dy = position.y - movedScene.y;
      const nextScenes = scenes.map((scene) => {
        if (movesCollapsedDeck && scene.deckId === movedScene.deckId) {
          return { ...scene, x: scene.x + dx, y: scene.y + dy };
        }

        return scene.id === sceneId ? { ...scene, x: position.x, y: position.y } : scene;
      });
      const nextScenesById = new Map(nextScenes.map((scene) => [scene.id, scene]));
      const size = viewportSize();

      setScenes(nextScenes);
      setCameraTargets(cameraTargetsForScenes(nextScenes, size));
      setFrames((current) => framesForScenes(current, nextScenesById, size));
      if (movedScene.deckId) {
        setActiveSourceDeckId(movedScene.deckId);
      }
    },
    [expandedDeckId, scenes],
  );

  const removeRouteStop = useCallback(
    (frameId: string) => {
      const removedIndex = routeFrameIds.indexOf(frameId);
      const next = removeFrameFromRoute(routeFrameIds, frameId);

      if (next === routeFrameIds) {
        return;
      }

      setRouteFrameIds(next);
      const nextActive = routeIndexAfterRemoval(removedIndex, activeRouteIndex, next.length);

      setActiveRouteIndex(nextActive);

      if (removedIndex === activeRouteIndex) {
        // Hand the active frame to the survivor so the readout, the graph
        // highlight, and route.append.current agree on the current frame;
        // an emptied route leaves the scene as an unframed subject.
        const survivingFrame = framesById.get(next[nextActive] ?? "");

        setActiveFrameId(survivingFrame?.id);

        if (survivingFrame) {
          setActiveSceneId(survivingFrame.sceneId);
        }
      }

      syncDeckLayouts(next);
    },
    [activeRouteIndex, framesById, routeFrameIds, syncDeckLayouts],
  );

  /**
   * Break a card out of the chain: it leaves the route and stays where it
   * was dropped while the remaining chain closes ranks onto the leading
   * slots. The camera never moves.
   */
  const orphanScene = useCallback(
    (sceneId: string, position: Point) => {
      const frameId = framesBySceneId.get(sceneId)?.id;

      if (!frameId) {
        return;
      }

      const nextRoute = removeFrameFromRoute(routeFrameIds, frameId);

      if (nextRoute === routeFrameIds) {
        return;
      }

      const sourceDeckId = scenes.find((scene) => scene.id === sceneId)?.deckId;
      const currentOrder = routeFrameIds.flatMap((routedId) => {
        const routedSceneId = framesById.get(routedId)?.sceneId;
        const isSameDeck = !sourceDeckId || scenes.find(
          (scene) => scene.id === routedSceneId,
        )?.deckId === sourceDeckId;

        return routedSceneId && isSameDeck ? [routedSceneId] : [];
      });
      const slots = routeSlotsForScenes({ scenes, routeSceneIds: currentOrder });
      const remainingOrder = currentOrder.filter((routedId) => routedId !== sceneId);
      const closed = reseatScenesForOrder({ scenes, slots, orderedSceneIds: remainingOrder });
      const nextScenes = closed.map((scene) =>
        scene.id === sceneId ? { ...scene, x: position.x, y: position.y } : scene,
      );
      const nextScenesById = new Map(nextScenes.map((scene) => [scene.id, scene]));
      const size = viewportSize();

      setScenes(nextScenes);
      setCameraTargets(cameraTargetsForScenes(nextScenes, size));
      setFrames((current) => framesForScenes(current, nextScenesById, size));
      setRouteFrameIds(nextRoute);
      syncDeckLayouts(nextRoute);

      const removedIndex = routeFrameIds.indexOf(frameId);
      const nextActive = routeIndexAfterRemoval(removedIndex, activeRouteIndex, nextRoute.length);

      setActiveRouteIndex(nextActive);

      if (removedIndex === activeRouteIndex) {
        const survivingFrame = framesById.get(nextRoute[nextActive] ?? "");

        setActiveFrameId(survivingFrame?.id);

        if (survivingFrame) {
          setActiveSceneId(survivingFrame.sceneId);
        }
      }
    },
    [activeRouteIndex, framesById, framesBySceneId, routeFrameIds, scenes, syncDeckLayouts],
  );

  /**
   * Splice a framed orphan into the chain where it was dropped: the route
   * gains its frame at the given index and the chain bends through the drop
   * point — nobody re-seats.
   */
  const insertScene = useCallback(
    (sceneId: string, index: number, position: Point) => {
      const frameId = framesBySceneId.get(sceneId)?.id;

      if (!frameId) {
        return;
      }

      const sourceDeckId = scenes.find((scene) => scene.id === sceneId)?.deckId;
      const currentGroupFrameIds = sourceDeckId
        ? routeFrameIds.filter((routedFrameId) => {
            const routedSceneId = framesById.get(routedFrameId)?.sceneId;

            return scenes.find((scene) => scene.id === routedSceneId)?.deckId === sourceDeckId;
          })
        : routeFrameIds;
      const nextGroupFrameIds = insertFrameInRoute(currentGroupFrameIds, frameId, index);
      const nextRoute = sourceDeckId
        ? replaceFrameGroupInRoute(routeFrameIds, currentGroupFrameIds, nextGroupFrameIds)
        : nextGroupFrameIds;

      if (nextRoute === routeFrameIds) {
        return;
      }

      const nextScenes = scenes.map((scene) =>
        scene.id === sceneId ? { ...scene, x: position.x, y: position.y } : scene,
      );
      const nextScenesById = new Map(nextScenes.map((scene) => [scene.id, scene]));
      const size = viewportSize();

      setScenes(nextScenes);
      setCameraTargets(cameraTargetsForScenes(nextScenes, size));
      setFrames((current) => framesForScenes(current, nextScenesById, size));
      setRouteFrameIds(nextRoute);
      syncDeckLayouts(nextRoute);

      const activeInNext = activeFrameId ? nextRoute.indexOf(activeFrameId) : -1;

      if (activeInNext >= 0) {
        setActiveRouteIndex(activeInNext);
      } else if (index <= activeRouteIndex) {
        setActiveRouteIndex(activeRouteIndex + 1);
      }
    },
    [
      activeFrameId,
      activeRouteIndex,
      framesById,
      framesBySceneId,
      routeFrameIds,
      scenes,
      syncDeckLayouts,
    ],
  );

  const toggleDeckStack = useCallback(
    () => {
      const size = viewportSize();

      if (activeDeck.id === GLOBAL_STAGE_ID) {
        const targetDeckId = contextualDeckId;
        let nextScenes = scenes;

        if (expandedDeckId) {
          const expandedLeadId = scenes.find(
            (scene) => scene.id === activeSceneId && scene.deckId === expandedDeckId,
          )?.id;
          nextScenes = arrangeDeckGroupAsStack({
            scenes: nextScenes,
            deckId: expandedDeckId,
            leadSceneId: expandedLeadId,
          });
        }

        const nextExpandedDeckId = expandedDeckId === targetDeckId ? null : targetDeckId;

        if (nextExpandedDeckId) {
          nextScenes = arrangeDeckGroupAsRow({
            scenes: nextScenes,
            deckId: nextExpandedDeckId,
            orderedSceneIds: routedSceneIdsByDeck.get(nextExpandedDeckId),
          });
        }

        const nextScenesById = new Map(nextScenes.map((scene) => [scene.id, scene]));

        setScenes(nextScenes);
        setCameraTargets(cameraTargetsForScenes(nextScenes, size));
        setFrames((current) => framesForScenes(current, nextScenesById, size));
        setExpandedDeckId(nextExpandedDeckId);
        setStagedSceneId(null);
        setActiveSourceDeckId(targetDeckId);
        setHoveredDeckId(null);
        const targetFrontScene = nextScenes
          .filter((scene) => scene.deckId === targetDeckId)
          .sort((first, second) => first.x - second.x || first.y - second.y)[0];

        if (targetFrontScene) {
          const targetFrame = framesBySceneId.get(targetFrontScene.id);
          const targetRouteIndex = targetFrame ? routeFrameIds.indexOf(targetFrame.id) : -1;

          setActiveSceneId(targetFrontScene.id);
          setActiveFrameId(targetFrame?.id);
          if (targetRouteIndex >= 0) {
            setActiveRouteIndex(targetRouteIndex);
          }
        }
        const cameraSize = canvasViewportSize();
        const cameraScenes = nextExpandedDeckId
          ? nextScenes.filter((scene) => scene.deckId === nextExpandedDeckId)
          : nextScenes;

        actions.focus(
          cameraTargetForScenes({
            scenes: cameraScenes,
            viewportSize: cameraSize,
            id: nextExpandedDeckId ? `${nextExpandedDeckId}-expanded` : "global-stage-overview",
            padding: 96,
          }),
          cameraSize,
        );
        return;
      }

      const nextMode: Exclude<DeckLayoutMode, "free"> =
        deckLayoutMode === "stack" ? "unstacked" : "stack";
      const beforeScene = scenes.find((scene) => scene.id === activeSceneId);
      const nextScenes = layoutScenesForDeckMode({
        scenes,
        mode: nextMode,
        leadSceneId: activeSceneId,
      });
      const nextScenesById = new Map(nextScenes.map((scene) => [scene.id, scene]));
      const afterScene = nextScenesById.get(activeSceneId);

      setScenes(nextScenes);
      setCameraTargets(cameraTargetsForScenes(nextScenes, size));
      setFrames((current) => framesForScenes(current, nextScenesById, size));
      setDeckLayoutMode(nextMode);
      setStagedSceneId(null);

      if (nextMode === "stack" && afterScene) {
        setViewportImmediately(
          viewportForSceneAtScale({
            scene: afterScene,
            scale: viewport.scale,
            viewportSize: size,
          }),
        );
        return;
      }

      setViewportImmediately(
        viewportPreservingScenePosition({
          beforeScene,
          afterScene,
          viewport,
        }),
      );
    },
    [
      activeDeck.id,
      activeSceneId,
      actions,
      contextualDeckId,
      deckLayoutMode,
      expandedDeckId,
      framesBySceneId,
      routeFrameIds,
      routedSceneIdsByDeck,
      scenes,
      setViewportImmediately,
      viewport,
    ],
  );

  const jumpToTarget = useCallback(
    (target: string) => {
      const trimmedTarget = target.trim();

      if (!trimmedTarget) {
        return;
      }

      const address =
        trimmedTarget.startsWith("?") || trimmedTarget.includes("=")
          ? parseCanvasAddress(trimmedTarget)
          : parseCanvasAddress(`scene=${trimmedTarget}`);

      if (address.frameId) {
        focusFrameById(address.frameId, address.scale);
      } else if (framesById.has(trimmedTarget)) {
        focusFrameById(trimmedTarget, address.scale);
      } else if (address.sceneId) {
        focusSceneById(address.sceneId, address.scale);
      }

      setSummon(null);
    },
    [focusFrameById, focusSceneById, framesById],
  );

  const dispatchCommand = useCallback(
    (commandId: CommandId) => {
      const isOrphanFrameFocused = Boolean(
        activeFrameId && !routeFrameIds.includes(activeFrameId),
      );

      switch (commandId) {
        case "zoom.in":
          previousOverviewScaleRef.current = viewport.scale;
          actions.flyToScale(computeZoomScale(viewport.scale, "in"), viewportCenter());
          return;
        case "zoom.out":
          if (viewport.scale > (previousOverviewScaleRef.current ?? DEFAULT_OVERVIEW_SCALE)) {
            actions.flyToScale(
              previousOverviewScaleRef.current ?? DEFAULT_OVERVIEW_SCALE,
              viewportCenter(),
            );
            return;
          }

          actions.flyToScale(computeZoomScale(viewport.scale, "out"), viewportCenter());
          return;
        case "canvas.reset": {
          const size = activeDeck.id === GLOBAL_STAGE_ID ? canvasViewportSize() : viewportSize();

          actions.focus(
            activeDeck.id === GLOBAL_STAGE_ID
              ? cameraTargetForScenes({
                  scenes,
                  viewportSize: size,
                  id: "global-stage-overview",
                  padding: 96,
                })
              : { id: "canvas-origin", x: size.width / 2, y: size.height / 2, scale: 1 },
            size,
          );
          setStagedSceneId(null);
          setActiveRouteIndex(0);
          setActiveFrameId(initialFrames[0]?.id);
          setActiveSceneId(initialFrames[0]?.sceneId ?? activeDeck.scenes[0].id);
          return;
        }
        case "canvas.overview": {
          const size = activeDeck.id === GLOBAL_STAGE_ID ? canvasViewportSize() : viewportSize();

          setStagedSceneId(null);
          actions.focus(
            cameraTargetForScenes({
              scenes,
              viewportSize: size,
              id: "deck-overview",
              padding: 96,
            }),
            size,
          );
          return;
        }
        case "chrome.toggle":
          setChromeVisible((current) => !current);
          return;
        case "palette.toggle":
          setGlobalSearchOpen(false);
          setPaletteOpen((current) => !current);
          return;
        case "search.toggle":
          if (isGlobalSearchOpen) {
            setGlobalSearchOpen(false);
            return;
          }

          previousOverviewScaleRef.current = viewport.scale;
          setGlobalSearchOpen(true);
          setPaletteOpen(false);
          setSummon(null);
          setStagedSceneId(null);
          return;
        case "scene.create.summon":
          setGlobalSearchOpen(false);
          setSummon("create-scene");
          return;
        case "scene.frame.current":
          toggleFrameFocus();
          return;
        case "route.append.current":
          appendCurrentFrameToRoute();
          return;
        // The three stop commands act on activeRouteIndex, which tracks the
        // last routed focus. While an orphan frame is focused that stop is
        // off-screen, so reordering (and persisting) it would be an invisible
        // edit — the commands go quiet instead.
        case "route.move.earlier": {
          const activeStopId = routeFrameIds[activeRouteIndex];

          if (activeStopId && !isOrphanFrameFocused) {
            moveRouteStop(activeStopId, -1);
          }
          return;
        }
        case "route.move.later": {
          const activeStopId = routeFrameIds[activeRouteIndex];

          if (activeStopId && !isOrphanFrameFocused) {
            moveRouteStop(activeStopId, 1);
          }
          return;
        }
        case "route.remove.current": {
          const activeStopId = routeFrameIds[activeRouteIndex];

          if (activeStopId && !isOrphanFrameFocused) {
            removeRouteStop(activeStopId);
          }
          return;
        }
        case "deck.stack.toggle":
          toggleDeckStack();
          return;
        case "jump.summon":
          setGlobalSearchOpen(false);
          setSummon("jump");
          return;
        case "summon.dismiss":
          // Peel overlays one layer per press: summon, then palette, then stage.
          if (summon) {
            setSummon(null);
            return;
          }
          if (isGlobalSearchOpen) {
            setGlobalSearchOpen(false);
            return;
          }
          if (isPaletteOpen) {
            setPaletteOpen(false);
            return;
          }
          setStagedSceneId(null);
          return;
        case "scene.focus.next":
          focusRouteFrameByIndex(activeRouteIndex + 1);
          return;
        case "scene.focus.previous":
          focusRouteFrameByIndex(activeRouteIndex - 1);
          return;
      }
    },
    [
      actions,
      activeDeck,
      activeFrameId,
      activeRouteIndex,
      appendCurrentFrameToRoute,
      focusRouteFrameByIndex,
      initialFrames,
      isGlobalSearchOpen,
      isPaletteOpen,
      moveRouteStop,
      removeRouteStop,
      routeFrameIds,
      scenes,
      summon,
      toggleDeckStack,
      toggleFrameFocus,
      viewport.scale,
    ],
  );

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const commandId = commandForKeyboardEvent(event);

      if (!commandId) {
        return;
      }

      event.preventDefault();
      dispatchCommand(commandId);
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [dispatchCommand]);

  const handlePaletteCommand = useCallback(
    (commandId: CommandId) => {
      dispatchCommand(commandId);
      setPaletteOpen(false);
    },
    [dispatchCommand],
  );

  useEffect(() => {
    if (hasAppliedInitialAddress.current) {
      return;
    }

    hasAppliedInitialAddress.current = true;
    const address = parseCanvasAddress(window.location.search);
    const addressedFrame = address.frameId ? framesById.get(address.frameId) : undefined;
    const nextActiveSceneId = addressedFrame?.sceneId ?? address.sceneId;
    const nextStagedSceneId =
      address.viewMode === "stage"
        ? nextActiveSceneId ?? activeSceneId
        : undefined;
    const nextRouteIndex = address.frameId ? routeFrameIds.indexOf(address.frameId) : -1;
    const size = viewportSize();
    let nextScenes = scenes;

    function restoreAddressViewMode() {
      if (nextStagedSceneId) {
        setStagedSceneId(nextStagedSceneId);
      }
    }

    if (nextActiveSceneId) {
      setActiveSceneId(nextActiveSceneId);
      const sourceDeckId = scenes.find((scene) => scene.id === nextActiveSceneId)?.deckId;

      if (sourceDeckId) {
        setActiveSourceDeckId(sourceDeckId);
      }
    }

    if (addressedFrame) {
      setActiveFrameId(addressedFrame.id);
    }

    if (nextRouteIndex >= 0) {
      setActiveRouteIndex(nextRouteIndex);
    }

    restoreAddressViewMode();

    if (address.deckLayoutMode) {
      const routeSceneIds = routeFrameIds.flatMap(
        (frameId) => framesById.get(frameId)?.sceneId ?? [],
      );

      nextScenes = layoutScenesForDeckMode({
        scenes,
        mode: address.deckLayoutMode,
        leadSceneId: nextActiveSceneId,
        orderedSceneIds: routeSceneIds,
      });
      const nextScenesById = new Map(nextScenes.map((scene) => [scene.id, scene]));

      setScenes(nextScenes);
      setCameraTargets(cameraTargetsForScenes(nextScenes, size));
      setFrames((current) => framesForScenes(current, nextScenesById, size));
      if (activeDeck.id === GLOBAL_STAGE_ID) {
        const addressedDeckId = nextActiveSceneId
          ? scenes.find((scene) => scene.id === nextActiveSceneId)?.deckId
          : undefined;

        setExpandedDeckId(address.deckLayoutMode === "unstacked" ? addressedDeckId ?? null : null);
      } else {
        setDeckLayoutMode(address.deckLayoutMode);
      }
    }

    if (address.x !== undefined || address.y !== undefined) {
      setViewportImmediately({
        x: address.x ?? viewport.x,
        y: address.y ?? viewport.y,
        scale: address.scale ?? viewport.scale,
      });
      return;
    }

    if (address.deckLayoutMode === "stack" && nextActiveSceneId) {
      const scene = nextScenes.find((candidate) => candidate.id === nextActiveSceneId);

      if (scene) {
        setViewportImmediately(
          viewportForSceneAtScale({
            scene,
            scale: address.scale ?? viewport.scale,
            viewportSize: size,
          }),
        );
        return;
      }
    }

    if (address.frameId) {
      focusFrameById(address.frameId, address.scale, { immediate: true });
      restoreAddressViewMode();
      return;
    }

    if (address.sceneId) {
      focusSceneById(address.sceneId, address.scale, { immediate: true });
      restoreAddressViewMode();
    }
  }, [
    activeSceneId,
    focusFrameById,
    focusSceneById,
    framesById,
    routeFrameIds,
    scenes,
    setViewportImmediately,
    viewport,
  ]);

  useEffect(() => {
    const params = new URLSearchParams();
    params.set("presentation", activeDeck.id);
    params.set("deck", activeSourceDeckId);
    params.set("scene", activeSceneId);

    if (activeFrameId) {
      params.set("frame", activeFrameId);
    }

    if (stagedSceneId) {
      params.set("view", "stage");
    }

    params.set("layout", contextualLayoutMode);
    params.set("x", String(Math.round(viewport.x)));
    params.set("y", String(Math.round(viewport.y)));
    params.set("scale", String(Math.round(viewport.scale * 100) / 100));
    const nextUrl = `${window.location.pathname}?${params.toString()}`;

    const timer = window.setTimeout(() => {
      try {
        window.history.replaceState(null, "", nextUrl);
      } catch {
        // Last-resort guard: if a burst ever reaches the browser's history
        // rate limit, skip this write. The next settled change resyncs the URL.
      }
    }, URL_SYNC_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [
    activeDeck,
    activeSourceDeckId,
    activeFrameId,
    activeSceneId,
    contextualLayoutMode,
    stagedSceneId,
    viewport.scale,
    viewport.x,
    viewport.y,
  ]);

  const grid = gridForViewport(viewport);

  return (
    <main
      className="app-shell"
      aria-label="Shuttle workbench"
      style={
        {
          "--canvas-grid-step": `${grid.step}px`,
          "--canvas-grid-x": `${grid.x}px`,
          "--canvas-grid-y": `${grid.y}px`,
        } as CSSProperties
      }
    >
      <CanvasPlane
        scenes={scenes}
        viewport={viewport}
        gestureActions={actions}
        activeSceneId={canvasActiveSceneId}
        activeDeckId={activeSourceDeckId}
        framedSceneIds={framedSceneIds}
        deckLayoutMode={deckLayoutMode}
        expandedDeckId={expandedDeckId}
        onDeckHover={setHoveredDeckId}
        onDeckActivate={setActiveSourceDeckId}
        onSceneClick={stageSceneFromCanvas}
        onAttentionPointChange={setAttentionPoint}
        frames={frames}
        routeFrameIds={routeFrameIds}
        onDeckReorder={applyDeckOrder}
        onOrphanScene={orphanScene}
        onInsertScene={insertScene}
        onSceneReposition={repositionScene}
      />
      <WorkbenchChrome
        isVisible={isChromeVisible}
        isCommandIndexOpen={isPaletteOpen}
        onCommandIndexToggle={() => {
          setGlobalSearchOpen(false);
          setPaletteOpen((current) => !current);
        }}
        presentationId={activeDeck.id}
        activeDeckId={contextualDeckId}
        activeDeckTitle={contextualDeck?.title ?? activeDeck.title}
        activeDeckSceneIndex={contextualSceneIndex}
        activeDeckSceneTotal={contextualScenes.length}
        isDeckHoverContext={Boolean(hoveredDeckId)}
        activeSceneId={activeSceneId}
        activeFrameId={activeFrameId}
        routeIndex={activeRouteIndex}
        routeTotal={routeFrameIds.length}
        deckLayoutMode={contextualLayoutMode}
        viewport={viewport}
        persistStatus={persistStatus}
      />
      <CommandPalette isOpen={isPaletteOpen} onCommand={handlePaletteCommand} />
      <GlobalSlideSearch
        isOpen={isGlobalSearchOpen}
        slides={globalSearchSlides}
        activeSceneId={activeSceneId}
        onPreview={previewGlobalSearchScene}
        onAccept={() => setGlobalSearchOpen(false)}
        onQueryChange={updateGlobalSearchQuery}
      />
      <SummonSurface
        summon={summon}
        onCreateScene={createScene}
        onJump={jumpToTarget}
        onDismiss={() => setSummon(null)}
      />
      <PresentationStage scene={stagedScene} />
    </main>
  );
}
