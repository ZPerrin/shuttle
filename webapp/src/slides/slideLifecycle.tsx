import { createContext, useContext, useMemo, type ReactNode } from "react";

export type SlideScene = "canvas" | "presentation";

export type SlideLifecycleReason =
  | "canvas-foreground"
  | "canvas-offscreen"
  | "canvas-covered"
  | "presentation-foreground"
  | "unmanaged";

export type SlideLifecycleState = {
  slideId: string;
  scene: SlideScene;
  isActive: boolean;
  /**
   * Whether this hosted instance is eligible for viewport-bound disposable
   * work. Presentation is always visible; a covered or offscreen canvas copy
   * is not. `isActive` remains the canvas-versus-presentation ownership gate.
   */
  // Optional during the additive rollout so existing test/third-party hosts
  // retain their prior "visible" behavior. Canvas and presentation hosts
  // always provide it.
  isVisible?: boolean;
  /** Additive resource gate: `isActive && isVisible` for canvas, always true
   * for an active presentation instance. Existing owners remain opt-in during
   * the progressive rollout. */
  isResourceActive?: boolean;
  reason: SlideLifecycleReason;
};

const unmanagedLifecycle: SlideLifecycleState = {
  slideId: "unmanaged",
  scene: "presentation",
  isActive: true,
  isVisible: true,
  isResourceActive: true,
  reason: "unmanaged",
};

const SlideLifecycleContext = createContext<SlideLifecycleState>(unmanagedLifecycle);

export function SlideLifecycleProvider({
  state,
  children,
}: {
  state: SlideLifecycleState;
  children: ReactNode;
}) {
  const { slideId, scene, isActive, isVisible, isResourceActive, reason } = state;
  // Hosts re-render on every camera frame and build `state` inline. Keep the
  // context value stable while its fields are, or each frame of a flight
  // re-renders every slide that reads its lifecycle.
  const value = useMemo<SlideLifecycleState>(
    () => ({ slideId, scene, isActive, isVisible, isResourceActive, reason }),
    [slideId, scene, isActive, isVisible, isResourceActive, reason],
  );

  return (
    <SlideLifecycleContext.Provider value={value}>
      {children}
    </SlideLifecycleContext.Provider>
  );
}

/**
 * Identifies the host instance that currently owns disposable slide work.
 *
 * Session/domain state still belongs above the canvas and presentation
 * instances. Scene-local view state may remain mounted while covered.
 * Effects, observers, media, timers, and interaction state should be started
 * only while `isActive` and cleaned up both when it becomes false and when
 * the instance unmounts.
 */
export function useSlideLifecycle(): SlideLifecycleState {
  return useContext(SlideLifecycleContext);
}
