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
import { PresentationScene } from "./renderers/PresentationScene";
import {
  DEFAULT_DECK_ID,
  EXPORTED_DECK_ID,
  getDeck,
  getRegisteredDecks,
} from "./decks/registry";
import { composeGlobalScene, GLOBAL_SCENE_ID } from "./decks/globalScene";
import type { Deck } from "./decks/types";
import type { SlideDefinition } from "./slides/types";
import {
  appendFrameToRoute,
  arrangeDeckGroupAsRow,
  arrangeDeckGroupAsStack,
  arrangeSlidesAsDeckRow,
  arrangeSlidesAsDeckStack,
  arrangeSlidesAsDeckStacks,
  cameraTargetForSlideFrame,
  cameraTargetForSlides,
  createSlideAtAttention,
  frameLabelForSlide,
  insertFrameInRoute,
  moveFrameInRoute,
  parseCanvasAddress,
  removeFrameFromRoute,
  reseatSlidesForOrder,
  routeIndexAfterRemoval,
  routeSlotsForSlides,
  slideAtScreenPoint,
  viewportForSlideAtScale,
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

function slideCenter(slide: SlideDefinition) {
  return {
    x: slide.x + slide.width / 2,
    y: slide.y + slide.height / 2,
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

function viewportPreservingSlidePosition({
  beforeSlide,
  afterSlide,
  viewport,
}: {
  beforeSlide?: SlideDefinition;
  afterSlide?: SlideDefinition;
  viewport: { x: number; y: number; scale: number };
}) {
  if (!beforeSlide || !afterSlide) {
    return viewport;
  }

  const beforeCenter = slideCenter(beforeSlide);
  const afterCenter = slideCenter(afterSlide);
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

function layoutSlidesForDeckMode({
  slides,
  mode,
  leadSlideId,
  orderedSlideIds,
}: {
  slides: SlideDefinition[];
  mode: DeckLayoutMode;
  leadSlideId?: string;
  orderedSlideIds?: string[];
}) {
  const isGlobalScene = slides.some((slide) => slide.deckId);
  const targetDeckId = leadSlideId
    ? slides.find((slide) => slide.id === leadSlideId)?.deckId
    : undefined;

  if (mode === "stack") {
    if (isGlobalScene) {
      return targetDeckId
        ? arrangeDeckGroupAsStack({ slides, deckId: targetDeckId, leadSlideId })
        : arrangeSlidesAsDeckStacks({ slides, leadSlideId });
    }

    return arrangeSlidesAsDeckStack({ slides, leadSlideId });
  }

  if (mode === "unstacked") {
    return isGlobalScene && targetDeckId
      ? arrangeDeckGroupAsRow({ slides, deckId: targetDeckId, orderedSlideIds })
      : arrangeSlidesAsDeckRow({ slides, orderedSlideIds });
  }

  return slides;
}

function cameraTargetsForSlides(slides: SlideDefinition[], size: { width: number; height: number }) {
  return slides.map((slide) => {
    const target = cameraTargetForSlideFrame({
      slide,
      viewportSize: size,
      padding: 64,
    });

    return {
      ...target,
      id: slide.id,
    };
  });
}

function framesForSlides(
  frames: CameraFrame[],
  slidesById: Map<string, SlideDefinition>,
  size: { width: number; height: number },
) {
  return frames.map((frame) => {
    const slide = slidesById.get(frame.slideId);

    if (!slide) {
      return frame;
    }

    const target = cameraTargetForSlideFrame({
      slide,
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
  const routedIds = deck.route.filter((slideId) => targetsById.has(slideId));
  const unroutedIds = deck.cameraTargets
    .map((target) => target.id)
    .filter((slideId) => !routedIds.includes(slideId));

  return [...routedIds, ...unroutedIds].map((slideId) => {
    const target = targetsById.get(slideId)!;
    const slide = deck.slides.find((candidate) => candidate.id === slideId);
    const frameId = `${slideId}-frame-001`;

    return {
      id: frameId,
      slideId,
      label: slide ? frameLabelForSlide(slide, 1) : `${slideId} frame 001`,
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

      return composeGlobalScene(registeredDecks);
    },
    [injectedDeck, registeredDecks],
  );
  const initialLayoutMode: DeckLayoutMode = activeDeck.id === GLOBAL_SCENE_ID ? "stack" : "free";
  const initialViewport = useMemo(() => {
    if (activeDeck.id !== GLOBAL_SCENE_ID) {
      return undefined;
    }

    const size = canvasViewportSize();

    return focusCameraTarget(
      cameraTargetForSlides({
        slides: activeDeck.slides,
        viewportSize: size,
        id: "global-scene-overview",
        padding: 96,
      }),
      size,
    );
  }, [activeDeck]);
  const { viewport, actions, setViewportImmediately } = useViewportController(initialViewport);
  const initialFrames = useMemo(() => framesForDeck(activeDeck), [activeDeck]);
  const [slides, setSlides] = useState(activeDeck.slides);
  const [cameraTargets, setCameraTargets] = useState(activeDeck.cameraTargets);
  const [frames, setFrames] = useState(initialFrames);
  const [routeFrameIds, setRouteFrameIds] = useState(() => {
    const routedSlideIds = new Set(activeDeck.route);

    return initialFrames
      .filter((frame) => routedSlideIds.has(frame.slideId))
      .map((frame) => frame.id);
  });
  const [isChromeVisible, setChromeVisible] = useState(true);
  const [isPaletteOpen, setPaletteOpen] = useState(false);
  const [isGlobalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState("");
  const [summon, setSummon] = useState<SummonKind | null>(null);
  const [deckLayoutMode, setDeckLayoutMode] = useState<DeckLayoutMode>(initialLayoutMode);
  const [activeSlideId, setActiveSlideId] = useState(initialFrames[0]?.slideId ?? activeDeck.slides[0].id);
  const initialSourceDeckId = activeDeck.slides.find(
    (slide) => slide.id === (initialFrames[0]?.slideId ?? activeDeck.slides[0].id),
  )?.deckId ?? activeDeck.id;
  const [activeSourceDeckId, setActiveSourceDeckId] = useState(initialSourceDeckId);
  const [hoveredDeckId, setHoveredDeckId] = useState<string | null>(null);
  const [expandedDeckId, setExpandedDeckId] = useState<string | null>(null);
  const [activeFrameId, setActiveFrameId] = useState<string | undefined>(initialFrames[0]?.id);
  const [activeRouteIndex, setActiveRouteIndex] = useState(0);
  const [presentedSlideId, setPresentedSlideId] = useState<string | null>(null);
  const attentionPointRef = useRef(viewportCenter());
  const hasAppliedInitialAddress = useRef(false);
  const previousOverviewScaleRef = useRef<number | null>(null);
  const persistStatus = useSyncExternalStore(subscribeWriteBackStatus, getWriteBackStatus);
  // deckId -> serialized layout at connect time or last handed to the writer,
  // so an unedited deck never gains a sidecar.
  const lastQueuedLayoutsRef = useRef(new Map<string, string>());
  const persistableDecks = useMemo(
    () => (activeDeck.id === GLOBAL_SCENE_ID ? registeredDecks : [activeDeck]),
    [activeDeck, registeredDecks],
  );

  /**
   * The single write-back fan-out: every route commit hands its next route
   * here; each deck whose sidecar projection changed goes to the debounced
   * writer. Frames never change slide identity, so current frames are safe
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

  const routedSlideIdsByDeck = useMemo(() => {
    const ordered = new Map<string, string[]>();

    for (const frameId of routeFrameIds) {
      const slideId = framesById.get(frameId)?.slideId;
      const deckId = slideId ? slides.find((slide) => slide.id === slideId)?.deckId : undefined;

      if (slideId && deckId) {
        ordered.set(deckId, [...(ordered.get(deckId) ?? []), slideId]);
      }
    }

    return ordered;
  }, [framesById, routeFrameIds, slides]);

  const framedSlideIds = useMemo(() => {
    return Array.from(new Set(frames.map((frame) => frame.slideId)));
  }, [frames]);

  const framesBySlideId = useMemo(() => {
    return new Map(frames.map((frame) => [frame.slideId, frame] satisfies [string, CameraFrame]));
  }, [frames]);

  const presentedSlide = useMemo(() => {
    return presentedSlideId
      ? slides.find((slide) => slide.id === presentedSlideId)
      : undefined;
  }, [slides, presentedSlideId]);

  useEffect(() => {
    if (!isGlobalSearchOpen) {
      clearSearchHighlights();
      return;
    }

    syncSearchHighlights(activeSlideId, globalSearchQuery);

    return clearSearchHighlights;
  }, [activeSlideId, globalSearchQuery, isGlobalSearchOpen, slides]);
  const contextualDeckId = hoveredDeckId ?? activeSourceDeckId;
  const contextualDeck = useMemo(
    () => registeredDecks.find((deck) => deck.id === contextualDeckId),
    [contextualDeckId, registeredDecks],
  );
  const contextualSlides = useMemo(
    () => slides.filter((slide) => (slide.deckId ?? activeDeck.id) === contextualDeckId),
    [activeDeck.id, contextualDeckId, slides],
  );
  const contextualSlideIndex = Math.max(
    0,
    contextualSlides.findIndex((slide) => slide.id === activeSlideId),
  );
  const contextualLayoutMode: DeckLayoutMode = activeDeck.id === GLOBAL_SCENE_ID
    ? expandedDeckId === contextualDeckId
      ? "unstacked"
      : "stack"
    : deckLayoutMode;
  const globalSearchSlides = useMemo<GlobalSlideSearchItem[]>(() => {
    const sourceDecks = activeDeck.id === GLOBAL_SCENE_ID ? registeredDecks : [activeDeck];

    return slides.map((slide) => {
      const sourceDeck = sourceDecks.find((deck) => deck.id === (slide.deckId ?? activeDeck.id));
      const sourceSlides = sourceDeck?.slides ?? slides;
      const sourceIndex = sourceSlides.findIndex((candidate) => candidate.id === slide.id);

      return {
        slideId: slide.id,
        title: slide.id,
        deckId: sourceDeck?.id ?? slide.deckId ?? activeDeck.id,
        deckTitle: sourceDeck?.title ?? activeDeck.title,
        slideIndex: sourceIndex >= 0 ? sourceIndex : 0,
        slideTotal: sourceSlides.length,
        searchableText: [
          searchableText(slide.content),
          slide.searchText,
        ].join(" "),
      };
    });
  }, [activeDeck, registeredDecks, slides]);
  const globalSearchHasMatches = useMemo(
    () => filterGlobalSlides(globalSearchSlides, globalSearchQuery).length > 0,
    [globalSearchQuery, globalSearchSlides],
  );
  const canvasActiveSlideId =
    isGlobalSearchOpen && globalSearchQuery.trim() && !globalSearchHasMatches
      ? undefined
      : activeSlideId;

  const layoutModeForSlide = useCallback(
    (slideId: string): DeckLayoutMode => {
      const slide = slides.find((candidate) => candidate.id === slideId);

      if (!slide?.deckId || activeDeck.id !== GLOBAL_SCENE_ID) {
        return deckLayoutMode;
      }

      return expandedDeckId === slide.deckId ? "unstacked" : "stack";
    },
    [activeDeck.id, deckLayoutMode, expandedDeckId, slides],
  );

  const previewGlobalSearchSlide = useCallback(
    (slideId: string) => {
      const slide = slides.find((candidate) => candidate.id === slideId);

      if (!slide) {
        return;
      }

      const size = searchPreviewViewportSize();
      const modelSize = viewportSize();
      let nextSlides = slides;

      if (activeDeck.id === GLOBAL_SCENE_ID && slide.deckId) {
        if (expandedDeckId && expandedDeckId !== slide.deckId) {
          const priorLeadId = slides.find(
            (candidate) => candidate.id === activeSlideId && candidate.deckId === expandedDeckId,
          )?.id;
          nextSlides = arrangeDeckGroupAsStack({
            slides: nextSlides,
            deckId: expandedDeckId,
            leadSlideId: priorLeadId,
          });
        }

        if (expandedDeckId !== slide.deckId) {
          nextSlides = arrangeDeckGroupAsRow({
            slides: nextSlides,
            deckId: slide.deckId,
            orderedSlideIds: routedSlideIdsByDeck.get(slide.deckId),
          });
        }

        setExpandedDeckId(slide.deckId);
      } else if (layoutModeForSlide(slideId) === "stack") {
        nextSlides = layoutSlidesForDeckMode({ slides, mode: "stack", leadSlideId: slideId });
      }
      const nextSlidesById = new Map(nextSlides.map((candidate) => [candidate.id, candidate]));
      const targetSlide = nextSlidesById.get(slideId) ?? slide;
      const frame = framesBySlideId.get(slideId);
      const routeIndex = frame ? routeFrameIds.indexOf(frame.id) : -1;

      if (nextSlides !== slides) {
        setSlides(nextSlides);
        setCameraTargets(cameraTargetsForSlides(nextSlides, modelSize));
        setFrames((current) => framesForSlides(current, nextSlidesById, modelSize));
      }

      setPresentedSlideId(null);
      setHoveredDeckId(null);
      setActiveSlideId(slideId);
      setActiveSourceDeckId(slide.deckId ?? activeDeck.id);
      setActiveFrameId(frame?.id);
      if (routeIndex >= 0) {
        setActiveRouteIndex(routeIndex);
      }

      actions.focus(
        cameraTargetForSlideFrame({ slide: targetSlide, viewportSize: size, padding: 72 }),
        size,
      );
    },
    [
      actions,
      activeDeck.id,
      activeSlideId,
      expandedDeckId,
      framesBySlideId,
      layoutModeForSlide,
      routeFrameIds,
      routedSlideIdsByDeck,
      slides,
    ],
  );

  const updateGlobalSearchQuery = useCallback((query: string) => {
    // Clear synchronously so a zero-result edit cannot leave the previous
    // browser highlight painted until another slide preview occurs.
    clearSearchHighlights();
    setGlobalSearchQuery(query);
  }, []);

  /**
   * Re-arrange the deck stack around a lead slide and sync slides, camera
   * targets, and frames to the new arrangement. Returns the rearranged lead
   * slide so callers can reframe the camera on it.
   */
  const restackAroundSlide = useCallback(
    (leadSlideId: string) => {
      const size = viewportSize();
      const nextSlides = layoutSlidesForDeckMode({ slides, mode: "stack", leadSlideId });
      const nextSlidesById = new Map(nextSlides.map((slide) => [slide.id, slide]));

      setSlides(nextSlides);
      setCameraTargets(cameraTargetsForSlides(nextSlides, size));
      setFrames((current) => framesForSlides(current, nextSlidesById, size));

      return { slide: nextSlidesById.get(leadSlideId), size };
    },
    [slides],
  );

  const presentSlide = useCallback(
    (slide: SlideDefinition) => {
      const frame = frames.find((candidate) => candidate.slideId === slide.id);
      const routeIndex = frame ? routeFrameIds.indexOf(frame.id) : -1;

      setActiveSlideId(slide.id);
      setActiveSourceDeckId(slide.deckId ?? activeDeck.id);
      setActiveFrameId(frame?.id);
      setPresentedSlideId(slide.id);

      if (routeIndex >= 0) {
        setActiveRouteIndex(routeIndex);
      }
    },
    [activeDeck.id, frames, routeFrameIds],
  );

  const presentSlideFromCanvas = useCallback(
    (slideId: string) => {
      const slide = slides.find((candidate) => candidate.id === slideId);

      if (!slide) {
        return;
      }

      // Keep the map scale the user chose, but center the camera behind the
      // presentation scene so dismissing it returns to this card in context.
      setViewportImmediately(
        viewportForSlideAtScale({
          slide,
          scale: viewport.scale,
          viewportSize: viewportSize(),
        }),
      );
      presentSlide(slide);
    },
    [slides, setViewportImmediately, presentSlide, viewport.scale],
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
      setActiveSlideId(frame.slideId);
      const frameDeckId = slides.find((slide) => slide.id === frame.slideId)?.deckId;

      if (frameDeckId) {
        setActiveSourceDeckId(frameDeckId);
      }

      if (presentedSlideId) {
        setPresentedSlideId(frame.slideId);
      }

      if (layoutModeForSlide(frame.slideId) === "stack") {
        const { slide, size } = restackAroundSlide(frame.slideId);

        if (presentedSlideId && slide) {
          setViewportImmediately(
            viewportForSlideAtScale({
              slide,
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
      layoutModeForSlide,
      restackAroundSlide,
      routeFrameIds,
      slides,
      setViewportImmediately,
      presentedSlideId,
      viewport.scale,
    ],
  );

  const focusSlideById = useCallback(
    (slideId: string, scale?: number, focusOptions?: FocusOptions) => {
      const target = cameraTargetsById.get(slideId);

      if (!target) {
        return;
      }

      setPresentedSlideId(null);
      setActiveSlideId(slideId);
      const sourceDeckId = slides.find((slide) => slide.id === slideId)?.deckId;

      if (sourceDeckId) {
        setActiveSourceDeckId(sourceDeckId);
      }
      setActiveFrameId(undefined);

      if (layoutModeForSlide(slideId) === "stack") {
        const { slide, size } = restackAroundSlide(slideId);

        if (slide) {
          setViewportImmediately(
            viewportForSlideAtScale({
              slide,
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
      layoutModeForSlide,
      restackAroundSlide,
      slides,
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

      setPresentedSlideId(null);
      setActiveSlideId(frame.slideId);
      const sourceDeckId = slides.find((slide) => slide.id === frame.slideId)?.deckId;

      if (sourceDeckId) {
        setActiveSourceDeckId(sourceDeckId);
      }
      setActiveFrameId(frame.id);
      setActiveRouteIndex(routeIndex >= 0 ? routeIndex : activeRouteIndex);

      if (layoutModeForSlide(frame.slideId) === "stack") {
        const { slide, size } = restackAroundSlide(frame.slideId);

        if (slide) {
          setViewportImmediately(
            viewportForSlideAtScale({
              slide,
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
      layoutModeForSlide,
      restackAroundSlide,
      routeFrameIds,
      slides,
      setViewportImmediately,
      viewport.scale,
    ],
  );

  const createSlide = useCallback(() => {
    const { slide, cameraTarget } = createSlideAtAttention({
      viewport,
      attentionPoint: attentionPointRef.current,
    });

    setSlides((current) => [...current, slide]);
    setCameraTargets((current) => [...current, cameraTarget]);
    setPresentedSlideId(null);
    setActiveSlideId(slide.id);
    setActiveFrameId(undefined);
    setDeckLayoutMode("free");
    setSummon(null);
    actions.focus(cameraTarget, viewportSize());
  }, [actions, viewport]);

  const toggleFrameFocus = useCallback(() => {
    if (presentedSlideId) {
      setPresentedSlideId(null);
      return;
    }

    const activeSlide = slides.find((candidate) => candidate.id === activeSlideId);
    const slideUnderPointer = slideAtScreenPoint({
      slides,
      viewport,
      point: attentionPointRef.current,
    });
    const slide = layoutModeForSlide(activeSlideId) === "stack"
      ? activeSlide
      : slideUnderPointer ?? activeSlide;

    if (!slide) {
      return;
    }

    presentSlide(slide);
  }, [
    activeSlideId,
    layoutModeForSlide,
    slides,
    presentSlide,
    presentedSlideId,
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
   * The one reorder path: permute the route, re-seat every routed slide onto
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

      const slideIdForFrame = (frameId: string) => framesById.get(frameId)?.slideId;
      const currentSlideOrder = routeFrameIds.flatMap((frameId) => slideIdForFrame(frameId) ?? []);
      const nextSlideOrder = nextRouteFrameIds.flatMap((frameId) => slideIdForFrame(frameId) ?? []);
      const slots = routeSlotsForSlides({ slides, routeSlideIds: currentSlideOrder });
      const nextSlides = reseatSlidesForOrder({ slides, slots, orderedSlideIds: nextSlideOrder });
      const nextSlidesById = new Map(nextSlides.map((slide) => [slide.id, slide]));
      const size = viewportSize();

      setSlides(nextSlides);
      setCameraTargets(cameraTargetsForSlides(nextSlides, size));
      setFrames((current) => framesForSlides(current, nextSlidesById, size));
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
    [activeFrameId, activeRouteIndex, framesById, routeFrameIds, slides, syncDeckLayouts],
  );

  const moveRouteStop = useCallback(
    (frameId: string, direction: -1 | 1) => {
      applyRouteFrameOrder(moveFrameInRoute(routeFrameIds, frameId, direction));
    },
    [applyRouteFrameOrder, routeFrameIds],
  );

  const applyDeckOrder = useCallback(
    (orderedSlideIds: string[]) => {
      const sourceDeckId = slides.find((slide) => slide.id === orderedSlideIds[0])?.deckId;

      if (sourceDeckId) {
        const currentSlideOrder = routeFrameIds.flatMap((frameId) => {
          const slideId = framesById.get(frameId)?.slideId;

          return slideId && slides.find((slide) => slide.id === slideId)?.deckId === sourceDeckId
            ? [slideId]
            : [];
        });
        const currentGroupFrameIds = currentSlideOrder.flatMap(
          (slideId) => framesBySlideId.get(slideId)?.id ?? [],
        );
        const nextGroupFrameIds = orderedSlideIds.flatMap(
          (slideId) => framesBySlideId.get(slideId)?.id ?? [],
        );
        const slots = routeSlotsForSlides({ slides, routeSlideIds: currentSlideOrder });
        const nextSlides = reseatSlidesForOrder({ slides, slots, orderedSlideIds });
        const nextSlidesById = new Map(nextSlides.map((slide) => [slide.id, slide]));
        const nextRoute = replaceFrameGroupInRoute(
          routeFrameIds,
          currentGroupFrameIds,
          nextGroupFrameIds,
        );
        const size = viewportSize();

        setSlides(nextSlides);
        setCameraTargets(cameraTargetsForSlides(nextSlides, size));
        setFrames((current) => framesForSlides(current, nextSlidesById, size));
        setRouteFrameIds(nextRoute);
        syncDeckLayouts(nextRoute);

        if (activeFrameId) {
          setActiveRouteIndex(Math.max(0, nextRoute.indexOf(activeFrameId)));
        }
        return;
      }

      applyRouteFrameOrder(
        orderedSlideIds.flatMap((slideId) => framesBySlideId.get(slideId)?.id ?? []),
      );
    },
    [
      activeFrameId,
      applyRouteFrameOrder,
      framesById,
      framesBySlideId,
      routeFrameIds,
      slides,
      syncDeckLayouts,
    ],
  );

  const repositionSlide = useCallback(
    (slideId: string, position: Point) => {
      const movedSlide = slides.find((slide) => slide.id === slideId);

      if (!movedSlide) {
        return;
      }

      const movesCollapsedDeck = Boolean(
        movedSlide.deckId && expandedDeckId !== movedSlide.deckId,
      );
      const dx = position.x - movedSlide.x;
      const dy = position.y - movedSlide.y;
      const nextSlides = slides.map((slide) => {
        if (movesCollapsedDeck && slide.deckId === movedSlide.deckId) {
          return { ...slide, x: slide.x + dx, y: slide.y + dy };
        }

        return slide.id === slideId ? { ...slide, x: position.x, y: position.y } : slide;
      });
      const nextSlidesById = new Map(nextSlides.map((slide) => [slide.id, slide]));
      const size = viewportSize();

      setSlides(nextSlides);
      setCameraTargets(cameraTargetsForSlides(nextSlides, size));
      setFrames((current) => framesForSlides(current, nextSlidesById, size));
      if (movedSlide.deckId) {
        setActiveSourceDeckId(movedSlide.deckId);
      }
    },
    [expandedDeckId, slides],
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
        // an emptied route leaves the slide as an unframed subject.
        const survivingFrame = framesById.get(next[nextActive] ?? "");

        setActiveFrameId(survivingFrame?.id);

        if (survivingFrame) {
          setActiveSlideId(survivingFrame.slideId);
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
  const orphanSlide = useCallback(
    (slideId: string, position: Point) => {
      const frameId = framesBySlideId.get(slideId)?.id;

      if (!frameId) {
        return;
      }

      const nextRoute = removeFrameFromRoute(routeFrameIds, frameId);

      if (nextRoute === routeFrameIds) {
        return;
      }

      const sourceDeckId = slides.find((slide) => slide.id === slideId)?.deckId;
      const currentOrder = routeFrameIds.flatMap((routedId) => {
        const routedSlideId = framesById.get(routedId)?.slideId;
        const isSameDeck = !sourceDeckId || slides.find(
          (slide) => slide.id === routedSlideId,
        )?.deckId === sourceDeckId;

        return routedSlideId && isSameDeck ? [routedSlideId] : [];
      });
      const slots = routeSlotsForSlides({ slides, routeSlideIds: currentOrder });
      const remainingOrder = currentOrder.filter((routedId) => routedId !== slideId);
      const closed = reseatSlidesForOrder({ slides, slots, orderedSlideIds: remainingOrder });
      const nextSlides = closed.map((slide) =>
        slide.id === slideId ? { ...slide, x: position.x, y: position.y } : slide,
      );
      const nextSlidesById = new Map(nextSlides.map((slide) => [slide.id, slide]));
      const size = viewportSize();

      setSlides(nextSlides);
      setCameraTargets(cameraTargetsForSlides(nextSlides, size));
      setFrames((current) => framesForSlides(current, nextSlidesById, size));
      setRouteFrameIds(nextRoute);
      syncDeckLayouts(nextRoute);

      const removedIndex = routeFrameIds.indexOf(frameId);
      const nextActive = routeIndexAfterRemoval(removedIndex, activeRouteIndex, nextRoute.length);

      setActiveRouteIndex(nextActive);

      if (removedIndex === activeRouteIndex) {
        const survivingFrame = framesById.get(nextRoute[nextActive] ?? "");

        setActiveFrameId(survivingFrame?.id);

        if (survivingFrame) {
          setActiveSlideId(survivingFrame.slideId);
        }
      }
    },
    [activeRouteIndex, framesById, framesBySlideId, routeFrameIds, slides, syncDeckLayouts],
  );

  /**
   * Splice a framed orphan into the chain where it was dropped: the route
   * gains its frame at the given index and the chain bends through the drop
   * point — nobody re-seats.
   */
  const insertSlide = useCallback(
    (slideId: string, index: number, position: Point) => {
      const frameId = framesBySlideId.get(slideId)?.id;

      if (!frameId) {
        return;
      }

      const sourceDeckId = slides.find((slide) => slide.id === slideId)?.deckId;
      const currentGroupFrameIds = sourceDeckId
        ? routeFrameIds.filter((routedFrameId) => {
            const routedSlideId = framesById.get(routedFrameId)?.slideId;

            return slides.find((slide) => slide.id === routedSlideId)?.deckId === sourceDeckId;
          })
        : routeFrameIds;
      const nextGroupFrameIds = insertFrameInRoute(currentGroupFrameIds, frameId, index);
      const nextRoute = sourceDeckId
        ? replaceFrameGroupInRoute(routeFrameIds, currentGroupFrameIds, nextGroupFrameIds)
        : nextGroupFrameIds;

      if (nextRoute === routeFrameIds) {
        return;
      }

      const nextSlides = slides.map((slide) =>
        slide.id === slideId ? { ...slide, x: position.x, y: position.y } : slide,
      );
      const nextSlidesById = new Map(nextSlides.map((slide) => [slide.id, slide]));
      const size = viewportSize();

      setSlides(nextSlides);
      setCameraTargets(cameraTargetsForSlides(nextSlides, size));
      setFrames((current) => framesForSlides(current, nextSlidesById, size));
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
      framesBySlideId,
      routeFrameIds,
      slides,
      syncDeckLayouts,
    ],
  );

  const toggleDeckStack = useCallback(
    () => {
      const size = viewportSize();

      if (activeDeck.id === GLOBAL_SCENE_ID) {
        const targetDeckId = contextualDeckId;
        let nextSlides = slides;

        if (expandedDeckId) {
          const expandedLeadId = slides.find(
            (slide) => slide.id === activeSlideId && slide.deckId === expandedDeckId,
          )?.id;
          nextSlides = arrangeDeckGroupAsStack({
            slides: nextSlides,
            deckId: expandedDeckId,
            leadSlideId: expandedLeadId,
          });
        }

        const nextExpandedDeckId = expandedDeckId === targetDeckId ? null : targetDeckId;

        if (nextExpandedDeckId) {
          nextSlides = arrangeDeckGroupAsRow({
            slides: nextSlides,
            deckId: nextExpandedDeckId,
            orderedSlideIds: routedSlideIdsByDeck.get(nextExpandedDeckId),
          });
        }

        const nextSlidesById = new Map(nextSlides.map((slide) => [slide.id, slide]));

        setSlides(nextSlides);
        setCameraTargets(cameraTargetsForSlides(nextSlides, size));
        setFrames((current) => framesForSlides(current, nextSlidesById, size));
        setExpandedDeckId(nextExpandedDeckId);
        setPresentedSlideId(null);
        setActiveSourceDeckId(targetDeckId);
        setHoveredDeckId(null);
        const targetFrontSlide = nextSlides
          .filter((slide) => slide.deckId === targetDeckId)
          .sort((first, second) => first.x - second.x || first.y - second.y)[0];

        if (targetFrontSlide) {
          const targetFrame = framesBySlideId.get(targetFrontSlide.id);
          const targetRouteIndex = targetFrame ? routeFrameIds.indexOf(targetFrame.id) : -1;

          setActiveSlideId(targetFrontSlide.id);
          setActiveFrameId(targetFrame?.id);
          if (targetRouteIndex >= 0) {
            setActiveRouteIndex(targetRouteIndex);
          }
        }
        const cameraSize = canvasViewportSize();
        const cameraSlides = nextExpandedDeckId
          ? nextSlides.filter((slide) => slide.deckId === nextExpandedDeckId)
          : nextSlides;

        actions.focus(
          cameraTargetForSlides({
            slides: cameraSlides,
            viewportSize: cameraSize,
            id: nextExpandedDeckId ? `${nextExpandedDeckId}-expanded` : "global-scene-overview",
            padding: 96,
          }),
          cameraSize,
        );
        return;
      }

      const nextMode: Exclude<DeckLayoutMode, "free"> =
        deckLayoutMode === "stack" ? "unstacked" : "stack";
      const beforeSlide = slides.find((slide) => slide.id === activeSlideId);
      const nextSlides = layoutSlidesForDeckMode({
        slides,
        mode: nextMode,
        leadSlideId: activeSlideId,
      });
      const nextSlidesById = new Map(nextSlides.map((slide) => [slide.id, slide]));
      const afterSlide = nextSlidesById.get(activeSlideId);

      setSlides(nextSlides);
      setCameraTargets(cameraTargetsForSlides(nextSlides, size));
      setFrames((current) => framesForSlides(current, nextSlidesById, size));
      setDeckLayoutMode(nextMode);
      setPresentedSlideId(null);

      if (nextMode === "stack" && afterSlide) {
        setViewportImmediately(
          viewportForSlideAtScale({
            slide: afterSlide,
            scale: viewport.scale,
            viewportSize: size,
          }),
        );
        return;
      }

      setViewportImmediately(
        viewportPreservingSlidePosition({
          beforeSlide,
          afterSlide,
          viewport,
        }),
      );
    },
    [
      activeDeck.id,
      activeSlideId,
      actions,
      contextualDeckId,
      deckLayoutMode,
      expandedDeckId,
      framesBySlideId,
      routeFrameIds,
      routedSlideIdsByDeck,
      slides,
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
          : parseCanvasAddress(`slide=${trimmedTarget}`);

      if (address.frameId) {
        focusFrameById(address.frameId, address.scale);
      } else if (framesById.has(trimmedTarget)) {
        focusFrameById(trimmedTarget, address.scale);
      } else if (address.slideId) {
        focusSlideById(address.slideId, address.scale);
      }

      setSummon(null);
    },
    [focusFrameById, focusSlideById, framesById],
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
          const size = activeDeck.id === GLOBAL_SCENE_ID ? canvasViewportSize() : viewportSize();

          actions.focus(
            activeDeck.id === GLOBAL_SCENE_ID
              ? cameraTargetForSlides({
                  slides,
                  viewportSize: size,
                  id: "global-scene-overview",
                  padding: 96,
                })
              : { id: "canvas-origin", x: size.width / 2, y: size.height / 2, scale: 1 },
            size,
          );
          setPresentedSlideId(null);
          setActiveRouteIndex(0);
          setActiveFrameId(initialFrames[0]?.id);
          setActiveSlideId(initialFrames[0]?.slideId ?? activeDeck.slides[0].id);
          return;
        }
        case "canvas.overview": {
          const size = activeDeck.id === GLOBAL_SCENE_ID ? canvasViewportSize() : viewportSize();

          setPresentedSlideId(null);
          actions.focus(
            cameraTargetForSlides({
              slides,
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
          setPresentedSlideId(null);
          return;
        case "slide.create":
          setGlobalSearchOpen(false);
          createSlide();
          return;
        case "slide.frame.current":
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
          // Peel overlays one layer per press: summon, then palette, then presentation scene.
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
          setPresentedSlideId(null);
          return;
        case "slide.focus.next":
          focusRouteFrameByIndex(activeRouteIndex + 1);
          return;
        case "slide.focus.previous":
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
      slides,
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
    const nextActiveSlideId = addressedFrame?.slideId ?? address.slideId;
    const nextPresentedSlideId =
      address.viewMode === "presentation"
        ? nextActiveSlideId ?? activeSlideId
        : undefined;
    const nextRouteIndex = address.frameId ? routeFrameIds.indexOf(address.frameId) : -1;
    const size = viewportSize();
    let nextSlides = slides;

    function restoreAddressViewMode() {
      if (nextPresentedSlideId) {
        setPresentedSlideId(nextPresentedSlideId);
      }
    }

    if (nextActiveSlideId) {
      setActiveSlideId(nextActiveSlideId);
      const sourceDeckId = slides.find((slide) => slide.id === nextActiveSlideId)?.deckId;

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
      const routeSlideIds = routeFrameIds.flatMap(
        (frameId) => framesById.get(frameId)?.slideId ?? [],
      );

      nextSlides = layoutSlidesForDeckMode({
        slides,
        mode: address.deckLayoutMode,
        leadSlideId: nextActiveSlideId,
        orderedSlideIds: routeSlideIds,
      });
      const nextSlidesById = new Map(nextSlides.map((slide) => [slide.id, slide]));

      setSlides(nextSlides);
      setCameraTargets(cameraTargetsForSlides(nextSlides, size));
      setFrames((current) => framesForSlides(current, nextSlidesById, size));
      if (activeDeck.id === GLOBAL_SCENE_ID) {
        const addressedDeckId = nextActiveSlideId
          ? slides.find((slide) => slide.id === nextActiveSlideId)?.deckId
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

    if (address.deckLayoutMode === "stack" && nextActiveSlideId) {
      const slide = nextSlides.find((candidate) => candidate.id === nextActiveSlideId);

      if (slide) {
        setViewportImmediately(
          viewportForSlideAtScale({
            slide,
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

    if (address.slideId) {
      focusSlideById(address.slideId, address.scale, { immediate: true });
      restoreAddressViewMode();
    }
  }, [
    activeSlideId,
    focusFrameById,
    focusSlideById,
    framesById,
    routeFrameIds,
    slides,
    setViewportImmediately,
    viewport,
  ]);

  useEffect(() => {
    const params = new URLSearchParams();
    params.set("presentation", activeDeck.id);
    params.set("deck", activeSourceDeckId);
    params.set("slide", activeSlideId);

    if (activeFrameId) {
      params.set("frame", activeFrameId);
    }

    if (presentedSlideId) {
      params.set("view", "presentation");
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
    activeSlideId,
    contextualLayoutMode,
    presentedSlideId,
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
        slides={slides}
        viewport={viewport}
        gestureActions={actions}
        activeSlideId={canvasActiveSlideId}
        activeDeckId={activeSourceDeckId}
        framedSlideIds={framedSlideIds}
        deckLayoutMode={deckLayoutMode}
        expandedDeckId={expandedDeckId}
        onDeckHover={setHoveredDeckId}
        onDeckActivate={setActiveSourceDeckId}
        onSlideClick={presentSlideFromCanvas}
        onAttentionPointChange={setAttentionPoint}
        frames={frames}
        routeFrameIds={routeFrameIds}
        onDeckReorder={applyDeckOrder}
        onOrphanSlide={orphanSlide}
        onInsertSlide={insertSlide}
        onSlideReposition={repositionSlide}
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
        activeDeckSlideIndex={contextualSlideIndex}
        activeDeckSlideTotal={contextualSlides.length}
        isDeckHoverContext={Boolean(hoveredDeckId)}
        activeSlideId={activeSlideId}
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
        activeSlideId={activeSlideId}
        onPreview={previewGlobalSearchSlide}
        onAccept={() => setGlobalSearchOpen(false)}
        onQueryChange={updateGlobalSearchQuery}
      />
      <SummonSurface
        summon={summon}
        onJump={jumpToTarget}
        onDismiss={() => setSummon(null)}
      />
      <PresentationScene slide={presentedSlide} />
    </main>
  );
}
