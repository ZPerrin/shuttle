import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CommandPalette } from "./app/CommandPalette";
import { commandForKeyboardEvent } from "./app/keymap";
import { SummonSurface, type SummonKind } from "./app/SummonSurface";
import { WorkbenchChrome } from "./app/WorkbenchChrome";
import type { CommandId } from "./app/commands";
import { CanvasPlane } from "./canvas/CanvasPlane";
import { useViewportController } from "./canvas/useViewportController";
import type { CameraTarget } from "./canvas/viewport";
import { PresentationStage } from "./renderers/PresentationStage";
import { workbenchStory } from "./story/workbenchStory";
import type { SceneDefinition } from "./scenes/types";
import {
  appendFrameToRoute,
  createSceneAtAttention,
  parseCanvasAddress,
  scaleBandForScale,
  sceneAtScreenPoint,
  type CameraFrame,
} from "./workbench/canvasModel";

const PRESENTATION_ID = "self-demo";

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

function frameLabelForScene(scene: SceneDefinition): string {
  return `${scene.title.replace(/\b\w/g, (character) => character.toUpperCase())} frame 001`;
}

const initialFrames: CameraFrame[] = workbenchStory.cameraTargets.map((target) => {
  const scene = workbenchStory.scenes.find((candidate) => candidate.id === target.id);
  const frameId = `${target.id}-frame-001`;

  return {
    id: frameId,
    sceneId: target.id,
    label: scene ? frameLabelForScene(scene) : `${target.id} frame 001`,
    target: {
      ...target,
      id: frameId,
    },
  };
});

export function App() {
  const { viewport, actions } = useViewportController();
  const [scenes, setScenes] = useState(workbenchStory.scenes);
  const [cameraTargets, setCameraTargets] = useState(workbenchStory.cameraTargets);
  const [frames, setFrames] = useState(initialFrames);
  const [routeFrameIds, setRouteFrameIds] = useState(() => initialFrames.map((frame) => frame.id));
  const [isChromeVisible, setChromeVisible] = useState(true);
  const [isPaletteOpen, setPaletteOpen] = useState(false);
  const [summon, setSummon] = useState<SummonKind | null>(null);
  const [activeSceneId, setActiveSceneId] = useState(initialFrames[0]?.sceneId ?? workbenchStory.scenes[0].id);
  const [activeFrameId, setActiveFrameId] = useState<string | undefined>(initialFrames[0]?.id);
  const [activeRouteIndex, setActiveRouteIndex] = useState(0);
  const [stagedSceneId, setStagedSceneId] = useState<string | null>(null);
  const attentionPointRef = useRef(viewportCenter());
  const hasAppliedInitialAddress = useRef(false);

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

  const stagedScene = useMemo(() => {
    return stagedSceneId
      ? scenes.find((scene) => scene.id === stagedSceneId)
      : undefined;
  }, [scenes, stagedSceneId]);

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
        return;
      }

      actions.focus(frame.target, viewportSize());
    },
    [actions, framesById, routeFrameIds, stagedSceneId],
  );

  const focusSceneById = useCallback(
    (sceneId: string, scale?: number) => {
      const target = cameraTargetsById.get(sceneId);

      if (!target) {
        return;
      }

      setStagedSceneId(null);
      setActiveSceneId(sceneId);
      setActiveFrameId(undefined);
      actions.focus({ ...target, scale: scale ?? target.scale }, viewportSize());
    },
    [actions, cameraTargetsById],
  );

  const focusFrameById = useCallback(
    (frameId: string, scale?: number) => {
      const frame = framesById.get(frameId);

      if (!frame) {
        return;
      }

      const routeIndex = routeFrameIds.indexOf(frameId);

      setStagedSceneId(null);
      setActiveSceneId(frame.sceneId);
      setActiveFrameId(frame.id);
      setActiveRouteIndex(routeIndex >= 0 ? routeIndex : activeRouteIndex);
      actions.focus(
        {
          ...frame.target,
          scale: scale ?? frame.target.scale,
        },
        viewportSize(),
      );
    },
    [actions, activeRouteIndex, framesById, routeFrameIds],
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

    const sceneUnderPointer = sceneAtScreenPoint({
      scenes,
      viewport,
      point: attentionPointRef.current,
    });
    const scene = sceneUnderPointer ?? scenes.find((candidate) => candidate.id === activeSceneId);

    if (!scene) {
      return;
    }

    stageScene(scene);
  }, [
    activeSceneId,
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
          actions.zoom("in", viewportCenter());
          return;
        case "zoom.out":
          actions.zoom("out", viewportCenter());
          return;
        case "canvas.reset":
          actions.reset();
          setStagedSceneId(null);
          setActiveRouteIndex(0);
          setActiveFrameId(initialFrames[0]?.id);
          setActiveSceneId(initialFrames[0]?.sceneId ?? workbenchStory.scenes[0].id);
          return;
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
        case "jump.summon":
          setSummon("jump");
          return;
        case "summon.dismiss":
          setSummon(null);
          setPaletteOpen(false);
          return;
        case "scene.focus.next":
          focusRouteFrameByIndex(activeRouteIndex + 1);
          return;
        case "scene.focus.previous":
          focusRouteFrameByIndex(activeRouteIndex - 1);
          return;
      }
    },
    [actions, activeRouteIndex, appendCurrentFrameToRoute, focusRouteFrameByIndex, toggleFrameFocus],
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

    if (address.frameId) {
      focusFrameById(address.frameId, address.scale);
      return;
    }

    if (address.sceneId) {
      focusSceneById(address.sceneId, address.scale);
    }
  }, [focusFrameById, focusSceneById]);

  useEffect(() => {
    const params = new URLSearchParams();
    params.set("presentation", PRESENTATION_ID);
    params.set("scene", activeSceneId);

    if (activeFrameId) {
      params.set("frame", activeFrameId);
    }

    params.set("scale", String(Math.round(viewport.scale * 100) / 100));
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
  }, [activeFrameId, activeSceneId, viewport.scale]);

  return (
    <main className="app-shell" aria-label="Shuttle workbench">
      <CanvasPlane
        scenes={scenes}
        viewport={viewport}
        gestureActions={actions}
        activeSceneId={activeSceneId}
        framedSceneIds={framedSceneIds}
        onAttentionPointChange={setAttentionPoint}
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
