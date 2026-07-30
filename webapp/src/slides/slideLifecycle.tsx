import { createContext, useContext, type ReactNode } from "react";

export type SlideScene = "canvas" | "presentation";

export type SlideLifecycleReason =
  | "canvas-foreground"
  | "canvas-covered"
  | "presentation-foreground"
  | "unmanaged";

export type SlideLifecycleState = {
  slideId: string;
  scene: SlideScene;
  isActive: boolean;
  reason: SlideLifecycleReason;
};

const unmanagedLifecycle: SlideLifecycleState = {
  slideId: "unmanaged",
  scene: "presentation",
  isActive: true,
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
  return (
    <SlideLifecycleContext.Provider value={state}>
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
