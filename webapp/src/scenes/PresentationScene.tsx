import {
  forwardRef,
  useCallback,
  useLayoutEffect,
  useRef,
  type ForwardedRef,
} from "react";
import { SlideLifecycleProvider } from "../slides/slideLifecycle";
import type { SlideDefinition } from "../slides/types";

type PresentationSceneProps = {
  slide?: SlideDefinition;
  isActive?: boolean;
};

function PresentationSceneComponent(
  { slide, isActive = true }: PresentationSceneProps,
  forwardedRef: ForwardedRef<HTMLElement>,
) {
  const sceneRef = useRef<HTMLElement | null>(null);
  const lastContentFocusRef = useRef<HTMLElement | null>(null);
  const setSceneRef = useCallback(
    (node: HTMLElement | null) => {
      sceneRef.current = node;

      if (typeof forwardedRef === "function") {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    },
    [forwardedRef],
  );

  // Focus removal happens before layout-effect cleanup, so remember focused
  // descendants at focus time. After keyed replacement, recover only when
  // that descendant disconnected and focus fell back to the document body.
  // Persistent host controls sit outside this region and remain focused.
  useLayoutEffect(() => {
    const lastContentFocus = lastContentFocusRef.current;
    const activeElement = document.activeElement;

    if (
      lastContentFocus &&
      !lastContentFocus.isConnected &&
      (activeElement === document.body || activeElement === document.documentElement)
    ) {
      sceneRef.current?.focus({ preventScroll: true });
      lastContentFocusRef.current = null;
    }
  }, [slide?.id]);

  if (!slide) {
    return null;
  }

  return (
    <section
      ref={setSceneRef}
      className="presentation-scene"
      role="region"
      aria-label="Presentation scene"
      data-testid="presentation-scene"
      data-slide-id={slide.id}
      tabIndex={-1}
      onFocusCapture={(event) => {
        lastContentFocusRef.current =
          event.target instanceof HTMLElement && event.target !== sceneRef.current
            ? event.target
            : null;
      }}
    >
      {/* The presentation scene is the shipped page: author-supplied content only. Title,
          eyebrow, and body are app metadata and never render here. */}
      <SlideLifecycleProvider
        key={slide.id}
        state={{
          slideId: slide.id,
          scene: "presentation",
          isActive,
          isVisible: true,
          isResourceActive: isActive,
          reason: "presentation-foreground",
        }}
      >
        <div className="presentation-scene-surface">{slide.content}</div>
      </SlideLifecycleProvider>
    </section>
  );
}

export const PresentationScene = forwardRef(PresentationSceneComponent);
