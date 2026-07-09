import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { CommandPalette } from "./app/CommandPalette";
import { commandForKeyboardEvent } from "./app/keymap";
import { SummonSurface, type SummonKind } from "./app/SummonSurface";
import { WorkbenchChrome } from "./app/WorkbenchChrome";
import type { CommandId } from "./app/commands";
import { CanvasPlane } from "./canvas/CanvasPlane";
import { gridForViewport } from "./canvas/grid";
import type { Point } from "./canvas/viewport";
import {
  computeZoomScale,
  useViewportController,
  type FocusOptions,
} from "./canvas/useViewportController";
import type { CameraTarget } from "./canvas/viewport";
import { PresentationStage } from "./renderers/PresentationStage";
import { DEFAULT_DECK_ID, getDeck, resolveActiveDeckId } from "./decks/registry";
import type { Deck } from "./decks/types";
import type { SceneDefinition } from "./scenes/types";
import {
  appendFrameToRoute,
  arrangeScenesAsDeckRow,
  arrangeScenesAsDeckStack,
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
  scaleBandForScale,
  sceneAtScreenPoint,
  viewportForSceneAtScale,
  type CameraFrame,
  type DeckLayoutMode,
} from "./workbench/canvasModel";

const PRESENTATION_ID = "self-demo";
const DEFAULT_OVERVIEW_SCALE = 0.5;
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

function sceneCenter(scene: SceneDefinition) {
  return {
    x: scene.x + scene.width / 2,
    y: scene.y + scene.height / 2,
  };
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
}: {
  scenes: SceneDefinition[];
  mode: DeckLayoutMode;
  leadSceneId?: string;
}) {
  if (mode === "stack") {
    return arrangeScenesAsDeckStack({ scenes, leadSceneId });
  }

  if (mode === "unstacked") {
    return arrangeScenesAsDeckRow({ scenes });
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

export function App({ deck: injectedDeck }: { deck?: Deck } = {}) {
  const { viewport, actions, setViewportImmediately } = useViewportController();
  const activeDeck = useMemo(
    () =>
      injectedDeck ??
      getDeck(resolveActiveDeckId(window.location.search)) ??
      getDeck(DEFAULT_DECK_ID)!,
    [injectedDeck],
  );
  const initialFrames = useMemo(() => framesForDeck(activeDeck), [activeDeck]);
  const [scenes, setScenes] = useState(activeDeck.scenes);
  const [cameraTargets, setCameraTargets] = useState(activeDeck.cameraTargets);
  const [frames, setFrames] = useState(initialFrames);
  const [routeFrameIds, setRouteFrameIds] = useState(() => initialFrames.map((frame) => frame.id));
  const [isChromeVisible, setChromeVisible] = useState(true);
  const [isPaletteOpen, setPaletteOpen] = useState(false);
  const [summon, setSummon] = useState<SummonKind | null>(null);
  const [deckLayoutMode, setDeckLayoutMode] = useState<DeckLayoutMode>("free");
  const [activeSceneId, setActiveSceneId] = useState(initialFrames[0]?.sceneId ?? activeDeck.scenes[0].id);
  const [activeFrameId, setActiveFrameId] = useState<string | undefined>(initialFrames[0]?.id);
  const [activeRouteIndex, setActiveRouteIndex] = useState(0);
  const [stagedSceneId, setStagedSceneId] = useState<string | null>(null);
  const attentionPointRef = useRef(viewportCenter());
  const hasAppliedInitialAddress = useRef(false);
  const previousOverviewScaleRef = useRef<number | null>(null);

  const setAttentionPoint = useCallback((point: { x: number; y: number }) => {
    attentionPointRef.current = point;
  }, []);

  const cameraTargetsById = useMemo(() => {
    return new Map(cameraTargets.map((target) => [target.id, target] satisfies [string, CameraTarget]));
  }, [cameraTargets]);

  const framesById = useMemo(() => {
    return new Map(frames.map((frame) => [frame.id, frame] satisfies [string, CameraFrame]));
  }, [frames]);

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

  /**
   * Re-arrange the deck stack around a lead scene and sync scenes, camera
   * targets, and frames to the new arrangement. Returns the rearranged lead
   * scene so callers can reframe the camera on it.
   */
  const restackAroundScene = useCallback(
    (leadSceneId: string) => {
      const size = viewportSize();
      const nextScenes = arrangeScenesAsDeckStack({ scenes, leadSceneId });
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
      setActiveFrameId(frame?.id);
      setStagedSceneId(scene.id);

      if (routeIndex >= 0) {
        setActiveRouteIndex(routeIndex);
      }
    },
    [frames, routeFrameIds],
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

      if (stagedSceneId) {
        setStagedSceneId(frame.sceneId);
      }

      if (deckLayoutMode === "stack") {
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
      deckLayoutMode,
      framesById,
      restackAroundScene,
      routeFrameIds,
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
      setActiveFrameId(undefined);

      if (deckLayoutMode === "stack") {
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
      deckLayoutMode,
      restackAroundScene,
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
      setActiveFrameId(frame.id);
      setActiveRouteIndex(routeIndex >= 0 ? routeIndex : activeRouteIndex);

      if (deckLayoutMode === "stack") {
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
      deckLayoutMode,
      framesById,
      restackAroundScene,
      routeFrameIds,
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
    const scene = deckLayoutMode === "stack"
      ? activeScene
      : sceneUnderPointer ?? activeScene;

    if (!scene) {
      return;
    }

    stageScene(scene);
  }, [
    activeSceneId,
    deckLayoutMode,
    scenes,
    stageScene,
    stagedSceneId,
    viewport,
  ]);

  const appendCurrentFrameToRoute = useCallback(() => {
    if (!activeFrameId) {
      return;
    }

    setRouteFrameIds((current) => {
      const next = appendFrameToRoute(current, activeFrameId);
      setActiveRouteIndex(next.indexOf(activeFrameId));

      return next;
    });
  }, [activeFrameId]);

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

      const activeStopId =
        activeFrameId && nextRouteFrameIds.includes(activeFrameId)
          ? activeFrameId
          : routeFrameIds[activeRouteIndex];
      const nextActiveIndex = activeStopId ? nextRouteFrameIds.indexOf(activeStopId) : -1;

      if (nextActiveIndex >= 0) {
        setActiveRouteIndex(nextActiveIndex);
      }
    },
    [activeFrameId, activeRouteIndex, framesById, routeFrameIds, scenes],
  );

  const moveRouteStop = useCallback(
    (frameId: string, direction: -1 | 1) => {
      applyRouteFrameOrder(moveFrameInRoute(routeFrameIds, frameId, direction));
    },
    [applyRouteFrameOrder, routeFrameIds],
  );

  const applyDeckOrder = useCallback(
    (orderedSceneIds: string[]) => {
      applyRouteFrameOrder(
        orderedSceneIds.flatMap((sceneId) => framesBySceneId.get(sceneId)?.id ?? []),
      );
    },
    [applyRouteFrameOrder, framesBySceneId],
  );

  const repositionScene = useCallback(
    (sceneId: string, position: Point) => {
      const nextScenes = scenes.map((scene) =>
        scene.id === sceneId ? { ...scene, x: position.x, y: position.y } : scene,
      );
      const nextScenesById = new Map(nextScenes.map((scene) => [scene.id, scene]));
      const size = viewportSize();

      setScenes(nextScenes);
      setCameraTargets(cameraTargetsForScenes(nextScenes, size));
      setFrames((current) => framesForScenes(current, nextScenesById, size));
    },
    [scenes],
  );

  const removeRouteStop = useCallback(
    (frameId: string) => {
      setRouteFrameIds((current) => {
        const removedIndex = current.indexOf(frameId);
        const next = removeFrameFromRoute(current, frameId);

        if (next === current) {
          return current;
        }

        // Value-set (never a functional update) so StrictMode's double-invoked
        // updater stays idempotent, matching appendCurrentFrameToRoute.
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

        return next;
      });
    },
    [activeRouteIndex, framesById],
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

      const currentOrder = routeFrameIds.flatMap(
        (routedId) => framesById.get(routedId)?.sceneId ?? [],
      );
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
    [activeRouteIndex, framesById, framesBySceneId, routeFrameIds, scenes],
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

      const nextRoute = insertFrameInRoute(routeFrameIds, frameId, index);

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

      const activeInNext = activeFrameId ? nextRoute.indexOf(activeFrameId) : -1;

      if (activeInNext >= 0) {
        setActiveRouteIndex(activeInNext);
      } else if (index <= activeRouteIndex) {
        setActiveRouteIndex(activeRouteIndex + 1);
      }
    },
    [activeFrameId, activeRouteIndex, framesBySceneId, routeFrameIds, scenes],
  );

  const fitSceneInCanvas = useCallback(
    (sceneId: string) => {
      const size = viewportSize();
      const scene = scenes.find((candidate) => candidate.id === sceneId);
      const frame = frames.find((candidate) => candidate.sceneId === sceneId);
      const routeIndex = frame ? routeFrameIds.indexOf(frame.id) : -1;

      if (!scene) {
        return;
      }

      setStagedSceneId(null);
      setActiveSceneId(scene.id);
      setActiveFrameId(frame?.id);

      if (routeIndex >= 0) {
        setActiveRouteIndex(routeIndex);
      }

      const fitScene =
        deckLayoutMode === "stack" ? restackAroundScene(scene.id).scene : scene;

      if (!fitScene) {
        return;
      }

      const target = cameraTargetForSceneFrame({
        scene: fitScene,
        viewportSize: size,
        padding: 64,
      });

      if (target.scale > viewport.scale) {
        previousOverviewScaleRef.current = viewport.scale;
      }

      setViewportImmediately(
        viewportForSceneAtScale({
          scene: fitScene,
          scale: target.scale,
          viewportSize: size,
        }),
      );
    },
    [
      deckLayoutMode,
      frames,
      restackAroundScene,
      routeFrameIds,
      scenes,
      setViewportImmediately,
      viewport.scale,
    ],
  );

  const toggleDeckStack = useCallback(
    () => {
      const size = viewportSize();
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
    [activeSceneId, deckLayoutMode, scenes, setViewportImmediately, viewport],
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
          const size = viewportSize();

          actions.focus(
            { id: "canvas-origin", x: size.width / 2, y: size.height / 2, scale: 1 },
            size,
          );
          setStagedSceneId(null);
          setActiveRouteIndex(0);
          setActiveFrameId(initialFrames[0]?.id);
          setActiveSceneId(initialFrames[0]?.sceneId ?? activeDeck.scenes[0].id);
          return;
        }
        case "canvas.overview": {
          const size = viewportSize();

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
          setPaletteOpen((current) => !current);
          return;
        case "scene.create.summon":
          setSummon("create-scene");
          return;
        case "scene.frame.current":
          toggleFrameFocus();
          return;
        case "route.append.current":
          appendCurrentFrameToRoute();
          return;
        case "route.move.earlier": {
          const activeStopId = routeFrameIds[activeRouteIndex];

          if (activeStopId) {
            moveRouteStop(activeStopId, -1);
          }
          return;
        }
        case "route.move.later": {
          const activeStopId = routeFrameIds[activeRouteIndex];

          if (activeStopId) {
            moveRouteStop(activeStopId, 1);
          }
          return;
        }
        case "route.remove.current": {
          const activeStopId = routeFrameIds[activeRouteIndex];

          if (activeStopId) {
            removeRouteStop(activeStopId);
          }
          return;
        }
        case "deck.stack.toggle":
          toggleDeckStack();
          return;
        case "jump.summon":
          setSummon("jump");
          return;
        case "summon.dismiss":
          // Peel overlays one layer per press: summon, then palette, then stage.
          if (summon) {
            setSummon(null);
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
      activeRouteIndex,
      appendCurrentFrameToRoute,
      focusRouteFrameByIndex,
      initialFrames,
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
    }

    if (addressedFrame) {
      setActiveFrameId(addressedFrame.id);
    }

    if (nextRouteIndex >= 0) {
      setActiveRouteIndex(nextRouteIndex);
    }

    restoreAddressViewMode();

    if (address.deckLayoutMode) {
      nextScenes = layoutScenesForDeckMode({
        scenes,
        mode: address.deckLayoutMode,
        leadSceneId: nextActiveSceneId,
      });
      const nextScenesById = new Map(nextScenes.map((scene) => [scene.id, scene]));

      setScenes(nextScenes);
      setCameraTargets(cameraTargetsForScenes(nextScenes, size));
      setFrames((current) => framesForScenes(current, nextScenesById, size));
      setDeckLayoutMode(address.deckLayoutMode);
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
    params.set("presentation", PRESENTATION_ID);
    params.set("deck", activeDeck.id);
    params.set("scene", activeSceneId);

    if (activeFrameId) {
      params.set("frame", activeFrameId);
    }

    if (stagedSceneId) {
      params.set("view", "stage");
    }

    params.set("layout", deckLayoutMode);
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
    activeFrameId,
    activeSceneId,
    deckLayoutMode,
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
      data-scale-band={scaleBandForScale(viewport.scale)}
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
        activeSceneId={activeSceneId}
        framedSceneIds={framedSceneIds}
        deckLayoutMode={deckLayoutMode}
        onSceneClick={fitSceneInCanvas}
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
        onCommandIndexToggle={() => setPaletteOpen((current) => !current)}
        presentationId={PRESENTATION_ID}
        activeSceneId={activeSceneId}
        activeFrameId={activeFrameId}
        routeIndex={activeRouteIndex}
        routeTotal={routeFrameIds.length}
        deckLayoutMode={deckLayoutMode}
        scaleBand={scaleBandForScale(viewport.scale)}
        viewport={viewport}
      />
      <CommandPalette isOpen={isPaletteOpen} onCommand={handlePaletteCommand} />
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
