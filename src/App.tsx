import { useCallback, useEffect, useMemo, useState } from "react";
import { CommandPalette } from "./app/CommandPalette";
import { commandForKeyboardEvent } from "./app/keymap";
import { WorkbenchChrome } from "./app/WorkbenchChrome";
import type { CommandId } from "./app/commands";
import { CanvasPlane } from "./canvas/CanvasPlane";
import { useViewportController } from "./canvas/useViewportController";
import type { CameraTarget } from "./canvas/viewport";
import { workbenchStory } from "./story/workbenchStory";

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

export function App() {
  const { viewport, actions } = useViewportController();
  const [isChromeVisible, setChromeVisible] = useState(true);
  const [isPaletteOpen, setPaletteOpen] = useState(false);
  const [activeSceneIndex, setActiveSceneIndex] = useState(0);

  const cameraTargetsById = useMemo(() => {
    return new Map(workbenchStory.cameraTargets.map((target) => [target.id, target] satisfies [string, CameraTarget]));
  }, []);

  const focusSceneByIndex = useCallback(
    (nextIndex: number) => {
      const total = workbenchStory.route.length;
      const normalizedIndex = ((nextIndex % total) + total) % total;
      const nextSceneId = workbenchStory.route[normalizedIndex];
      const target = cameraTargetsById.get(nextSceneId);

      if (!target) {
        return;
      }

      setActiveSceneIndex(normalizedIndex);
      actions.focus(target, viewportSize());
    },
    [actions, cameraTargetsById],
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
          setActiveSceneIndex(0);
          return;
        case "chrome.toggle":
          setChromeVisible((current) => !current);
          return;
        case "palette.toggle":
          setPaletteOpen((current) => !current);
          return;
        case "scene.focus.next":
          focusSceneByIndex(activeSceneIndex + 1);
          return;
        case "scene.focus.previous":
          focusSceneByIndex(activeSceneIndex - 1);
          return;
      }
    },
    [actions, activeSceneIndex, focusSceneByIndex],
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

  return (
    <main className="app-shell" aria-label="Shuttle workbench">
      <CanvasPlane scenes={workbenchStory.scenes} viewport={viewport} gestureActions={actions} />
      <WorkbenchChrome
        isVisible={isChromeVisible}
        activeSceneId={workbenchStory.route[activeSceneIndex]}
        viewport={viewport}
      />
      <CommandPalette isOpen={isPaletteOpen} onCommand={handlePaletteCommand} />
    </main>
  );
}
